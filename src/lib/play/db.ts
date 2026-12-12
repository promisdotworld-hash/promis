import { store } from "@/lib/store";
import type { Db } from "./types";
/** The authority's documents in Promis's own store. mutate is compare-and-set on Postgres (a row's revision) and read-then-write elsewhere. */
export const storeDb: Db = { get: (k) => store.getDoc(k), mutate: (k, fn) => store.mutateDoc(k, fn) };
