import { useEffect } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { focusManager, onlineManager, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { Route, Routes } from "react-router"
import { jsonResponse, renderWithProviders } from "@/test/renderWithProviders"
import { mockApi, testUser, testWorkspaces } from "@/test/apiRoutes"
import { ME_QUERY_KEY } from "./auth-context"
import { ProtectedRoute } from "./ProtectedRoute"

const signedIn = () => jsonResponse(200, { user: testUser, workspaces: testWorkspaces })
const serverError = () => jsonResponse(500, { message: "Internal server error" })
const unreachable = (): Response => {
  throw new TypeError("Failed to fetch")
}

// Answers /auth/me with `respond`, which a test swaps as the server's state changes.
function renderProtectedPage(respond: () => Response | Promise<Response>) {
  const me = { respond, calls: 0 }
  mockApi({
    "GET /api/auth/me": () => {
      me.calls++
      return me.respond()
    },
  })
  let queryClient!: QueryClient
  function Page() {
    const client = useQueryClient()
    useEffect(() => {
      queryClient = client
    }, [client])
    return <input aria-label="Draft" />
  }
  renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/home" element={<Page />} />
      </Route>
      <Route path="/login" element={<p>Login page</p>} />
    </Routes>,
    { route: "/home" },
  )
  return { me, client: () => queryClient }
}

describe("AuthProvider", () => {
  afterEach(() => {
    focusManager.setFocused(undefined)
    onlineManager.setOnline(true)
  })

  it("keeps the page mounted when the session is refetched after a failed background refresh", async () => {
    const { me, client } = renderProtectedPage(signedIn)
    await userEvent.type(await screen.findByLabelText("Draft"), "unsaved")

    me.respond = serverError
    await act(() => client().invalidateQueries({ queryKey: ME_QUERY_KEY }))
    expect(client().getQueryState(ME_QUERY_KEY)?.status).toBe("error")

    // Held open, or the answer arrives before React renders the refetch.
    let answer!: (response: Response) => void
    me.respond = () => new Promise((resolve) => (answer = resolve))
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(me.calls).toBe(3))
    // Lets React render the refetching state before checking the page survived it.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(screen.getByLabelText("Draft")).toHaveValue("unsaved")

    await act(async () => answer(signedIn()))
    await waitFor(() => expect(client().getQueryState(ME_QUERY_KEY)?.status).toBe("success"))
    expect(screen.getByLabelText("Draft")).toHaveValue("unsaved")
  })

  it("stays on the retry screen when retrying offline, and recovers once back online", async () => {
    const { me } = renderProtectedPage(serverError)
    const retry = await screen.findByRole("button", { name: "Retry" })

    me.respond = unreachable
    act(() => onlineManager.setOnline(false))
    await userEvent.click(retry)
    await waitFor(() => expect(me.calls).toBe(2))
    expect(await screen.findByRole("heading", { name: "Could not reach the server" })).toBeInTheDocument()
    expect(screen.queryByText("Login page")).not.toBeInTheDocument()

    me.respond = signedIn
    act(() => onlineManager.setOnline(true))
    expect(await screen.findByLabelText("Draft")).toBeInTheDocument()
    expect(me.calls).toBe(3)
  })

  it("shows the retry screen, not login, when the page is opened offline", async () => {
    onlineManager.setOnline(false)
    renderProtectedPage(unreachable)

    expect(await screen.findByRole("heading", { name: "Could not reach the server" })).toBeInTheDocument()
    expect(screen.queryByText("Login page")).not.toBeInTheDocument()
  })
})
