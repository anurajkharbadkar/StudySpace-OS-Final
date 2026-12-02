/**
 * src/lib/domain/route-mutex.ts
 * 
 * StudySpace OS - Critical Section Serialization Mutex for Route Handlers
 * Serializes multi-step read-validate-generate-write operations across
 * admissions, seat allocations, payments, and attendance to prevent race conditions.
 */

let routeMutex = Promise.resolve();

export function withRouteMutex<T>(operation: () => Promise<T>): Promise<T> {
  const next = routeMutex.then(operation, operation);
  routeMutex = next.then(() => {}, () => {});
  return next;
}
