import { COMBAT_LIMITS, DEFAULT_GAME_STATUSES, STATUS_LIMITS } from "../constants";
import { isOnBoard } from "../../combat/hex";
import type { ActiveCombat, ActiveEffect, EnemyEncounter, GameState, QteSequenceResult, SceneId } from "../types";

/** Turns a parsed save of any older version into the current GameState, or null if it is not a save. */
export function migrateGameState(value: unknown): GameState | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }

    const candidate = value as Record<string, unknown>;
    if ((candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2
        && candidate.schemaVersion !== 3 && candidate.schemaVersion !== 4
        && candidate.schemaVersion !== 5 && candidate.schemaVersion !== 6
        && candidate.schemaVersion !== 7 && candidate.schemaVersion !== 8
        && candidate.schemaVersion !== 9)
        || !isSceneId(candidate.currentSceneId)
        || !isStringRecord(candidate.choicesMade)) {
        return null;
    }

    const sceneHistory = candidate.sceneHistory ?? [];
    const characterChoices = candidate.characterChoices ?? {};
    const statuses = candidate.statuses ?? {};
    const savedManaUnlocked = candidate.manaUnlocked;
    const discoveries = candidate.discoveries ?? [];
    const savedDeadFlag = candidate.isDead ?? false;
    const effects = candidate.effects ?? {};
    const qteResults = candidate.qteResults ?? {};
    const wasReset = isOldCombat(candidate.activeCombat);
    const activeCombat = wasReset ? null : candidate.activeCombat ?? null;
    // Versions 8 and 9 share every field except the combat shape.
    const isCurrent = candidate.schemaVersion === 8 || candidate.schemaVersion === 9;
    // Version 7 called the one-off message "combatMessage".
    const savedNotice = isCurrent ? candidate.notice : candidate.combatMessage;
    const notice = wasReset ? COMBAT_RESET_NOTICE : savedNotice;
    const inventory = isCurrent ? candidate.inventory : startingInventory(discoveries);
    const checkpoint = isCurrent ? candidate.checkpoint : "0_0";
    const deathReason = isCurrent ? candidate.deathReason : null;
    const enemyGroup = isCurrent ? candidate.enemyGroup : null;
    const mapUnlocked = isCurrent ? candidate.mapUnlocked : false;
    if (!isActiveCombat(activeCombat)) return null;
    if (!Array.isArray(sceneHistory)
        || !sceneHistory.every(isSceneId)
        || !isStringRecord(characterChoices)
        || !isValidStatuses(statuses)
        || (savedManaUnlocked !== undefined && typeof savedManaUnlocked !== "boolean")
        || (candidate.schemaVersion === 6 && typeof savedManaUnlocked !== "boolean")
        || !isStringArray(discoveries)
        || typeof savedDeadFlag !== "boolean"
        || !isActiveEffectsRecord(effects)
        || !isQteResultsRecord(qteResults)
        || ((candidate.schemaVersion === 7 || isCurrent) && candidate.activeCombat === undefined)
        || (notice !== undefined && typeof notice !== "string")
        || !isInventory(inventory)
        || !isSceneId(checkpoint)
        || (deathReason !== null && typeof deathReason !== "string")
        || !isEnemyEncounter(enemyGroup)
        || typeof mapUnlocked !== "boolean") {
        return null;
    }

    const migratedStatuses = { ...DEFAULT_GAME_STATUSES, ...statuses };
    const manaUnlocked = typeof savedManaUnlocked === "boolean"
        ? savedManaUnlocked
        : candidate.schemaVersion === 5 || (migratedStatuses.mana ?? 0) > 0;
    const isDead = savedDeadFlag || migratedStatuses.health === 0;
    if (isDead) migratedStatuses.health = 0;
    const migratedQteResults = { ...qteResults };
    migrateLegacyQteResults(migratedStatuses, migratedQteResults);

    return {
        schemaVersion: 9,
        currentSceneId: candidate.currentSceneId,
        sceneHistory,
        choicesMade: candidate.choicesMade,
        characterChoices,
        statuses: migratedStatuses,
        manaUnlocked,
        discoveries: [...new Set(discoveries)],
        isDead,
        effects,
        events: {},
        qteResults: migratedQteResults,
        activeCombat,
        inventory,
        checkpoint,
        deathReason,
        enemyGroup,
        mapUnlocked,
        ...(typeof notice === "string" ? { notice } : {}),
    };
}

const COMBAT_RESET_NOTICE = "This fight was reset after a game update.";

/** A fight saved by the square-grid prototype: it has a width, or no round counter. */
function isOldCombat(value: unknown): boolean {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const combat = value as Record<string, unknown>;
    return "width" in combat || !("round" in combat);
}

/** What a player of an older version already had: the Soul Redeemer and any gemstone they found. */
function startingInventory(discoveries: unknown): Record<string, number> {
    const found = Array.isArray(discoveries) && discoveries.includes("green-gemstone");
    return found ? { "soul-redeemer": 1, "green-gemstone": 1 } : { "soul-redeemer": 1 };
}

function isInventory(value: unknown): value is Record<string, number> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        && Object.values(value).every(isPositiveInteger);
}

function isEnemyEncounter(value: unknown): value is EnemyEncounter | null {
    if (value === null) return true;
    if (typeof value !== "object" || value === undefined || Array.isArray(value)) return false;
    const group = value as Record<string, unknown>;
    return typeof group.name === "string"
        && isPositiveInteger(group.count)
        && isPositiveNumber(group.speedMs)
        && isNonNegativeNumber(group.dropRate)
        && typeof group.dropItemId === "string"
        && typeof group.looted === "boolean";
}

function isActiveCombat(value: unknown): value is ActiveCombat | null {
    if (value === null) return true;
    if (!isRecord(value)) return false;
    const combat = value;
    const cols = combat.cols;
    const rows = combat.rows;
    if (typeof combat.encounterId !== "string" || combat.encounterId.trim() === ""
        || !isNonNegativeInteger(combat.seed)
        || !isPositiveInteger(combat.round)
        || !isPositiveInteger(cols) || cols < COMBAT_LIMITS.minCols || cols > COMBAT_LIMITS.maxCols
        || !isPositiveInteger(rows) || rows < COMBAT_LIMITS.minRows || rows > COMBAT_LIMITS.maxRows
        || !Array.isArray(combat.units) || !Array.isArray(combat.obstacles)
        || !Array.isArray(combat.hazards) || !Array.isArray(combat.intents)
        || !Array.isArray(combat.log)
        || !isPositiveInteger(combat.playerActions)
        || !isNonNegativeInteger(combat.playerActionsRemaining)
        || combat.playerActionsRemaining > combat.playerActions
        || (combat.phase !== "player" && combat.phase !== "enemy" && combat.phase !== "neutral")
        || !isPositiveInteger(combat.movingCellInterval)
        || !isNonNegativeInteger(combat.actionsSinceTerrainMove)
        || (combat.result !== undefined && combat.result !== "victory" && combat.result !== "retreat" && combat.result !== "defeat")) {
        return false;
    }

    const onBoard = (hex: unknown): boolean => isRecord(hex)
        && Number.isInteger(hex.q) && Number.isInteger(hex.r)
        && isOnBoard({ q: hex.q as number, r: hex.r as number }, cols, rows);
    const validUnits = combat.units.every((unit) => {
        if (!isRecord(unit)) return false;
        return typeof unit.id === "string" && unit.id.trim() !== ""
            && typeof unit.name === "string" && unit.name.trim() !== ""
            && (unit.side === "player" || unit.side === "enemy" || unit.side === "neutral")
            && isNonNegativeNumber(unit.health)
            && isPositiveNumber(unit.maxHealth)
            && onBoard(unit.position)
            && isRecord(unit.weapon) && isPositiveInteger(unit.weapon.reach);
    });
    return validUnits
        && combat.units.some((unit) => isRecord(unit) && unit.id === "player" && unit.side === "player");
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function migrateLegacyQteResults(
    statuses: Record<string, number>,
    qteResults: Record<SceneId, QteSequenceResult>,
): void {
    const legacyQteKeys = /^qte\.(\d+_\d+)\.(score|perfect|success|fail)$/u;
    const groups = new Map<SceneId, Partial<Record<"score" | "perfect" | "success" | "fail", number>>>();

    for (const [key, value] of Object.entries(statuses)) {
        const match = legacyQteKeys.exec(key);
        if (!match) continue;
        const sceneId = match[1];
        const field = match[2];
        if (!sceneId || !isSceneId(sceneId) || !field) continue;

        const result = groups.get(sceneId) ?? {};
        if (field === "score" || field === "perfect" || field === "success" || field === "fail") {
            result[field] = value;
        }
        groups.set(sceneId, result);
        delete statuses[key];
    }

    for (const [sceneId, result] of groups) {
        if (qteResults[sceneId]
            || result.score === undefined
            || result.perfect === undefined
            || result.success === undefined
            || result.fail === undefined) {
            continue;
        }

        const rounds = result.perfect + result.success + result.fail;
        qteResults[sceneId] = {
            score: result.score,
            perfectCount: result.perfect,
            successCount: result.success,
            failCount: result.fail,
            result: result.fail === rounds
                ? "fail"
                : result.perfect === rounds
                    ? "perfect"
                    : result.fail === 0
                        ? "success"
                        : "partial",
        };
    }
}

function isSceneId(value: unknown): value is SceneId {
    return typeof value === "string" && /^(\d+|death)_\d+$/u.test(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
    return typeof value === "object"
        && value !== null
        && !Array.isArray(value)
        && Object.values(value).every((entry) => typeof entry === "string");
}

function isValidStatuses(value: unknown): value is Record<string, number> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    return Object.entries(value).every(([status, entry]) => {
        if (typeof entry !== "number" || !Number.isFinite(entry)) return false;
        const limits = STATUS_LIMITS[status];
        return !limits || (entry >= limits.min && (limits.max === undefined || entry <= limits.max));
    });
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((entry) => typeof entry === "string" && entry.trim() !== "");
}

function isActiveEffectsRecord(value: unknown): value is Record<string, ActiveEffect> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    return Object.values(value).every((entry) => {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return false;
        const effect = entry as Record<string, unknown>;
        return (effect.kind === "buff" || effect.kind === "debuff")
            && typeof effect.target === "string"
            && typeof effect.magnitude === "number"
            && Number.isFinite(effect.magnitude)
            && effect.magnitude > 0
            && (effect.remainingChoices === null
                || (typeof effect.remainingChoices === "number"
                    && Number.isInteger(effect.remainingChoices)
                    && effect.remainingChoices > 0));
    });
}

function isQteResultsRecord(value: unknown): value is Record<SceneId, QteSequenceResult> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    return Object.entries(value).every(([sceneId, entry]) => {
        if (!isSceneId(sceneId) || typeof entry !== "object" || entry === null || Array.isArray(entry)) return false;
        const result = entry as Record<string, unknown>;
        return (result.result === "perfect" || result.result === "success"
            || result.result === "partial" || result.result === "fail")
            && isNonNegativeInteger(result.score)
            && isNonNegativeInteger(result.perfectCount)
            && isNonNegativeInteger(result.successCount)
            && isNonNegativeInteger(result.failCount);
    });
}

function isNonNegativeInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isPositiveNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}
