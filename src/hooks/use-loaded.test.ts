import { describe, expect, it } from "bun:test"
import { createLatestLoad, type LoadOutcome } from "./use-loaded"

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe("createLatestLoad", () => {
  it("reports the data a load resolves with", async () => {
    const reports: LoadOutcome<number>[] = []
    await createLatestLoad<number>((outcome) => reports.push(outcome)).run(() => Promise.resolve(7))
    expect(reports).toEqual([{ data: 7, failed: false }])
  })

  it("reports a failed load without data", async () => {
    const reports: LoadOutcome<number>[] = []
    await createLatestLoad<number>((outcome) => reports.push(outcome)).run(() => Promise.reject(new Error("503")))
    expect(reports).toEqual([{ data: null, failed: true }])
  })

  it("drops an earlier load that settles after a newer one", async () => {
    const reports: LoadOutcome<string>[] = []
    const loader = createLatestLoad<string>((outcome) => reports.push(outcome))
    const first = deferred<string>()
    const slow = loader.run(() => first.promise)
    await loader.run(() => Promise.resolve("new"))
    first.resolve("old")
    await slow
    expect(reports).toEqual([{ data: "new", failed: false }])
  })

  it("reports nothing once cancelled", async () => {
    const reports: LoadOutcome<string>[] = []
    const loader = createLatestLoad<string>((outcome) => reports.push(outcome))
    const pending = deferred<string>()
    const run = loader.run(() => pending.promise)
    loader.cancel()
    pending.resolve("late")
    await run
    expect(reports).toEqual([])
  })
})
