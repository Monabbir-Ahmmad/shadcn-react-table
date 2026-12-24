import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MAX_EMPTY_LOADS, useInfiniteScroll } from "./use-infinite-scroll"

/**
 * Controllable IntersectionObserver stand-in (jsdom has none). Each instance
 * records its callback + init so a test can drive intersection changes.
 */
class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []
  callback: IntersectionObserverCallback
  options?: IntersectionObserverInit
  observed = new Set<Element>()

  constructor(
    cb: IntersectionObserverCallback,
    options?: IntersectionObserverInit
  ) {
    this.callback = cb
    this.options = options
    MockIntersectionObserver.instances.push(this)
  }
  observe(el: Element) {
    this.observed.add(el)
  }
  unobserve(el: Element) {
    this.observed.delete(el)
  }
  disconnect() {
    this.observed.clear()
  }
  takeRecords() {
    return []
  }
  trigger(...states: boolean[]) {
    this.callback(
      states.map(
        (isIntersecting) => ({ isIntersecting }) as IntersectionObserverEntry
      ),
      this as unknown as IntersectionObserver
    )
  }
}

function latestObserver() {
  const { instances } = MockIntersectionObserver
  return instances[instances.length - 1]!
}

beforeEach(() => {
  MockIntersectionObserver.instances = []
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

type Props = Parameters<typeof useInfiniteScroll>[0]

function setup(overrides: Partial<Props> = {}) {
  const onLoadMore = vi.fn()
  const scrollRef = { current: document.createElement("div") }
  const base: Props = {
    enabled: true,
    hasNextPage: true,
    isFetchingNextPage: false,
    onLoadMore,
    scrollRef,
    ...overrides,
  }
  const view = renderHook((props: Props) => useInfiniteScroll(props), {
    initialProps: base,
  })
  /** Hands the hook a sentinel node, as React does when it mounts one. */
  const attach = (node: HTMLElement | null) =>
    act(() => view.result.current(node))
  const sentinel = document.createElement("div")
  attach(sentinel)
  const rerenderWith = (partial: Partial<Props>) =>
    view.rerender({ ...base, ...partial })
  return { onLoadMore, view, rerenderWith, attach, sentinel }
}

describe("useInfiniteScroll", () => {
  it("calls onLoadMore when the sentinel intersects", () => {
    const { onLoadMore } = setup()
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it("uses the newest entry when the browser batches several", () => {
    // A quick scroll right after mount can deliver the initial "not visible"
    // and the current "visible" record in one callback.
    const { onLoadMore } = setup()
    act(() => latestObserver().trigger(false, true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it("does not observe when hasNextPage is false", () => {
    const { onLoadMore } = setup({ hasNextPage: false })
    expect(MockIntersectionObserver.instances).toHaveLength(0)
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it("does not observe while a fetch is in flight", () => {
    const { onLoadMore } = setup({ isFetchingNextPage: true })
    expect(MockIntersectionObserver.instances).toHaveLength(0)
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it("stops observing once a fetch starts", () => {
    const { rerenderWith, sentinel } = setup()
    const observer = latestObserver()
    act(() => rerenderWith({ isFetchingNextPage: true }))
    expect(observer.observed.has(sentinel)).toBe(false)
  })

  it("does not observe at all when disabled", () => {
    setup({ enabled: false })
    expect(MockIntersectionObserver.instances).toHaveLength(0)
  })

  it("does not call onLoadMore when the sentinel is not intersecting", () => {
    const { onLoadMore } = setup()
    act(() => latestObserver().trigger(false))
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it("calls onLoadMore again after a fetch cycle while still intersecting", () => {
    const { onLoadMore, rerenderWith } = setup()
    const first = latestObserver()

    act(() => first.trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    // Consumer starts fetching, then finishes with a chunk too short to push
    // the sentinel away: the new observer's first report says "in view".
    act(() => rerenderWith({ isFetchingNextPage: true }))
    act(() => rerenderWith({ isFetchingNextPage: false }))
    expect(latestObserver()).not.toBe(first)
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("asks for nothing more when the chunk pushed the sentinel away", () => {
    const { onLoadMore, rerenderWith } = setup()

    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    // The fetch finishes. The reading from before the rows landed ("in
    // view") must not count: only the new observer's report does.
    act(() => rerenderWith({ isFetchingNextPage: true }))
    act(() => rerenderWith({ isFetchingNextPage: false }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    act(() => latestObserver().trigger(false))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it("calls the newest onLoadMore, and a new one asks for nothing by itself", () => {
    const { onLoadMore, rerenderWith } = setup()
    const observer = latestObserver()
    const next = vi.fn()

    act(() => rerenderWith({ onLoadMore: next }))
    expect(latestObserver()).toBe(observer)
    expect(next).not.toHaveBeenCalled()

    act(() => observer.trigger(true))
    expect(next).toHaveBeenCalledTimes(1)
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it("passes the threshold through as the observer rootMargin", () => {
    setup({ threshold: 300 })
    expect(latestObserver().options?.rootMargin).toContain("300px")
  })

  it("does not observe until a sentinel is attached", () => {
    const { attach } = setup()
    MockIntersectionObserver.instances = []
    attach(null)
    expect(MockIntersectionObserver.instances).toHaveLength(0)
  })

  it("observes a sentinel that mounts after the first render", () => {
    const { attach, onLoadMore } = setup()
    attach(null)
    const late = document.createElement("div")
    attach(late)
    expect(latestObserver().observed.has(late)).toBe(true)
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it("stops watching the old sentinel when a new one replaces it", () => {
    const { attach, sentinel } = setup()
    const first = latestObserver()
    attach(document.createElement("div"))
    expect(first.observed.has(sentinel)).toBe(false)
    expect(latestObserver()).not.toBe(first)
  })
})

describe("useInfiniteScroll after a load that added no rows", () => {
  /** Asks for a chunk, then ends the load with the rows it is given. */
  function failOnce(overrides: Partial<Props> = {}) {
    const view = setup({ rowCount: 50, ...overrides })
    act(() => latestObserver().trigger(true))
    act(() => view.rerenderWith({ isFetchingNextPage: true }))
    act(() => view.rerenderWith({ isFetchingNextPage: false }))
    // The new observer's first report: the bottom is still in reach.
    act(() => latestObserver().trigger(true))
    expect(view.onLoadMore).toHaveBeenCalledTimes(1)
    return view
  }

  it("asks again once the sentinel left and came back", () => {
    const { onLoadMore } = failOnce()
    act(() => latestObserver().trigger(false))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("asks again when both changes come in one batch", () => {
    const { onLoadMore } = failOnce()
    act(() => latestObserver().trigger(false, true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("looks again when the rows change", () => {
    const { onLoadMore, rerenderWith, sentinel } = failOnce()
    const observer = latestObserver()
    const observe = vi.spyOn(observer, "observe")
    act(() => rerenderWith({ rowCount: 51 }))
    expect(latestObserver()).toBe(observer)
    expect(observe).toHaveBeenCalledWith(sentinel)
    act(() => observer.trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("asks again when hasNextPage turned off and on", () => {
    const { onLoadMore, rerenderWith } = failOnce()
    act(() => rerenderWith({ hasNextPage: false }))
    act(() => rerenderWith({ hasNextPage: true }))
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("asks again after an empty chunk, which came with new data", () => {
    const { onLoadMore, rerenderWith } = setup({ rowCount: 50, data: ["a"] })
    act(() => latestObserver().trigger(true))
    act(() => rerenderWith({ isFetchingNextPage: true }))
    act(() => rerenderWith({ data: ["a"] }))
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("looks again when the new data comes after the load ended", () => {
    const data = ["a"]
    const { onLoadMore, rerenderWith } = failOnce({ data })
    const observe = vi.spyOn(latestObserver(), "observe")
    act(() => rerenderWith({ data: ["a"] }))
    expect(observe).toHaveBeenCalledTimes(1)
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("stops after a number of loads with new data and no new rows", () => {
    // Data built inline is new on every render, so a request that keeps
    // failing looks like chunks that keep coming back empty.
    const { onLoadMore, rerenderWith } = setup({ rowCount: 50, data: [] })
    const load = (props: Partial<Props>) => {
      act(() => latestObserver().trigger(true))
      act(() => rerenderWith({ ...props, isFetchingNextPage: true }))
      act(() => rerenderWith({ ...props, data: [] }))
    }
    for (let i = 0; i < 30; i++) load({})
    expect(onLoadMore).toHaveBeenCalledTimes(1 + MAX_EMPTY_LOADS)

    // New rows start the count again, and so does scrolling away and back.
    for (let i = 0; i < 30; i++) load({ rowCount: 51 })
    expect(onLoadMore).toHaveBeenCalledTimes(2 * (1 + MAX_EMPTY_LOADS))
    act(() => latestObserver().trigger(false))
    for (let i = 0; i < 30; i++) load({ rowCount: 51 })
    expect(onLoadMore).toHaveBeenCalledTimes(3 * (1 + MAX_EMPTY_LOADS))
  })

  it("counts a chunk that replaced as many older rows as a load", () => {
    const { onLoadMore, rerenderWith } = setup({ rowCount: 50, lastRow: "a" })
    act(() => latestObserver().trigger(true))
    act(() => rerenderWith({ isFetchingNextPage: true }))
    act(() => rerenderWith({ lastRow: "b" }))
    act(() => latestObserver().trigger(true))
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })
})
