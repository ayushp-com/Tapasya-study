// "use client";

// import { useCallback, useEffect, useRef, useState } from "react";
// import { createClient } from "@/lib/supabase/client";

// export type SyncedTask = {
//   id: number;
//   title: string;
//   subject: string;
//   deadline: string;
//   completed: boolean;
// };

// // Changes not yet saved to the database. null means "delete this task".
// type Pending = Record<string, SyncedTask | null>;
// type Store = { tasks: SyncedTask[]; pending: Pending };

// const TABLE = "todo_tasks";
// const OLD_KEY = "tapasya-tasks"; // where tasks were saved before
// const cacheKey = (userId: string) => `tapasya-tasks:${userId}`;
// const PAGE = 1000;

// const supabase = createClient();

// const applyPending = (tasks: SyncedTask[], pending: Pending) => {
//   const byId = new Map(tasks.map(task => [String(task.id), task]));
//   const added: SyncedTask[] = [];

//   for (const [id, task] of Object.entries(pending)) {
//     if (!task) byId.delete(id);
//     else if (byId.has(id)) byId.set(id, task);
//     else added.push(task);
//   }
//   return [...added, ...byId.values()];
// };

// const readJson = (key: string) => {
//   try {
//     return JSON.parse(localStorage.getItem(key) ?? "null");
//   } catch {
//     return null;
//   }
// };

// /**
//  * Works like useState for tasks, and also saves them to Supabase.
//  * A copy stays in the browser, so changes made offline are sent later.
//  */
// export function useSyncedTasks() {
//   const [tasks, setState] = useState<SyncedTask[]>([]);
//   const [syncError, setSyncError] = useState("");
//   const store = useRef<Store>({ tasks: [], pending: {} });
//   const userId = useRef("");
//   const running = useRef(false);
//   const again = useRef(false);

//   const persist = useCallback(() => {
//     if (!userId.current) return;
//     try {
//       localStorage.setItem(cacheKey(userId.current), JSON.stringify(store.current));
//     } catch (error) {
//       console.error("Could not cache tasks:", error);
//     }
//   }, []);

//   // Sends local changes, then downloads the latest list. Only one run at a time.
//   const sync = useCallback(async () => {
//     const uid = userId.current;
//     if (!uid) return;
//     if (running.current) {
//       again.current = true;
//       return;
//     }
//     running.current = true;

//     try {
//       do {
//         again.current = false;

//         const sent = Object.entries(store.current.pending);
//         const upserts = sent.flatMap(([, task]) => (task ? [{ ...task, user_id: uid }] : []));
//         const deletes = sent.filter(([, task]) => !task).map(([id]) => Number(id));

//         if (upserts.length) {
//           const { error } = await supabase.from(TABLE).upsert(upserts, { onConflict: "user_id,id" });
//           if (error) throw error;
//         }
//         if (deletes.length) {
//           const { error } = await supabase.from(TABLE).delete().eq("user_id", uid).in("id", deletes);
//           if (error) throw error;
//         }

//         // Keep anything that was changed again while we were saving
//         for (const [id, task] of sent) {
//           if (store.current.pending[id] === task) delete store.current.pending[id];
//         }
//         persist();

//         const remote: SyncedTask[] = [];
//         for (let from = 0; ; from += PAGE) {
//           const { data, error } = await supabase
//             .from(TABLE)
//             .select("id, title, subject, deadline, completed")
//             .eq("user_id", uid)
//             .order("id", { ascending: false })
//             .range(from, from + PAGE - 1);
//           if (error) throw error;

//           remote.push(...(data ?? []).map((row: SyncedTask) => ({ ...row, id: Number(row.id) })));
//           if ((data?.length ?? 0) < PAGE) break;
//         }

//         if (userId.current !== uid) return;
//         store.current.tasks = applyPending(remote, store.current.pending);
//         setState(store.current.tasks);
//         persist();
//         setSyncError("");
//       } while (again.current);
//     } catch (error: any) {
//       console.error("Could not sync tasks:", error);
//       setSyncError(
//         `Tasks are saved on this device only for now. Sync failed: ${error?.message ?? "unknown error"}`
//       );
//     } finally {
//       running.current = false;
//     }
//   }, [persist]);

//   useEffect(() => {
//     let active = true;

//     const start = async () => {
//       const { data } = await supabase.auth.getSession();
//       const uid = data.session?.user.id;
//       if (!active || !uid) return;

//       const cached = readJson(cacheKey(uid));
//       const saved: Store = {
//         tasks: Array.isArray(cached?.tasks) ? cached.tasks : [],
//         pending: cached?.pending ?? {},
//       };

//       // One-time upload of tasks created before database saving existed
//       const old = readJson(OLD_KEY);
//       if (Array.isArray(old)) {
//         for (const item of old) {
//           const id = Number(item?.id);
//           if (!id || !item.title) continue;
//           saved.pending[String(id)] = {
//             id,
//             title: String(item.title),
//             subject: item.subject || "",
//             deadline: item.deadline || item.date || "",
//             completed: Boolean(item.completed),
//           };
//         }
//       }

//       userId.current = uid;
//       const pending = { ...saved.pending, ...store.current.pending };
//       store.current = { tasks: applyPending(saved.tasks, pending), pending };
//       setState(store.current.tasks);

//       try {
//         localStorage.setItem(cacheKey(uid), JSON.stringify(store.current));
//         // Removed only after the new copy is safely written
//         localStorage.removeItem(OLD_KEY);
//       } catch (error) {
//         console.error("Could not cache tasks:", error);
//       }

//       await sync();
//     };

//     void start();

//     // Retry failed saves and pick up changes made on other devices.
//     // The timed refresh is skipped while the tab is hidden; coming back to the tab refreshes right away.
//     const refresh = () => void sync();
//     const timed = () => {
//       if (document.visibilityState === "visible") void sync();
//     };
//     const onVisible = () => {
//       if (document.visibilityState === "visible") void sync();
//     };
//     const timer = window.setInterval(timed, 60000);
//     window.addEventListener("focus", refresh);
//     window.addEventListener("online", refresh);
//     document.addEventListener("visibilitychange", onVisible);

//     return () => {
//       active = false;
//       window.clearInterval(timer);
//       window.removeEventListener("focus", refresh);
//       window.removeEventListener("online", refresh);
//       document.removeEventListener("visibilitychange", onVisible);
//     };
//   }, [sync]);

//   const setTasks = useCallback(
//     (update: (current: SyncedTask[]) => SyncedTask[]) => {
//       const before = store.current.tasks;
//       const next = update(before);
//       const old = new Map(before.map(task => [task.id, task]));

//       for (const task of next) {
//         if (old.get(task.id) !== task) store.current.pending[String(task.id)] = task;
//         old.delete(task.id);
//       }
//       for (const id of old.keys()) store.current.pending[String(id)] = null;

//       store.current.tasks = next;
//       setState(next);
//       persist();
//       void sync();
//     },
//     [persist, sync]
//   );

//   return { tasks, setTasks, syncError };
// }