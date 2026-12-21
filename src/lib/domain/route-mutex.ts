import { AsyncLocalStorage } from "node:async_hooks";

/**
 * src/lib/domain/route-mutex.ts
 *
 * StudySpace OS - Critical Section Serialization Mutex for Route Handlers
 * Serializes multi-step read-validate-generate-write operations across
 * admissions, seat allocations, payments, and attendance to prevent race conditions.
 */

let routeMutex = Promise.resolve();
const routeMutationStorage = new AsyncLocalStorage<boolean>();

export function isInsideRouteMutation(): boolean {
  return routeMutationStorage.getStore() === true;
}

export function withRouteMutex<T>(operation: () => Promise<T>): Promise<T> {
  const next = routeMutex.then(
    () => routeMutationStorage.run(true, operation),
    () => routeMutationStorage.run(true, operation)
  );
  routeMutex = next.then(() => {}, () => {});
  return next;
}
