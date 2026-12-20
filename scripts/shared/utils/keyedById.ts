/** Keeps a table's keys as a type, and has the compiler check that each `id` repeats its key. */
export function keyedById<Entry extends { id: string }>() {
    return <Key extends string>(table: { [K in Key]: Entry & { id: K } }): { [K in Key]: Entry & { id: K } } => table;
}
