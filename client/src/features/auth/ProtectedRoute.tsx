import { Navigate, Outlet, useLocation } from "react-router"
import { Button } from "@/components/ui/button"
import { useAuth } from "./useAuth"
import { FullPageSpinner } from "./FullPageSpinner"

export function ProtectedRoute() {
  const { user, isLoading, authError, retryAuth } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <FullPageSpinner />
  }
  if (authError && !user) {
    return (
      <div className="flex min-h-svh items-center justify-center px-4">
        <div className="max-w-sm space-y-4 text-center" role="alert">
          <h1 className="text-lg font-semibold">Could not reach the server</h1>
          <p className="text-sm text-muted-foreground">
            Your session could not be verified right now. Please try again.
          </p>
          <Button type="button" onClick={retryAuth}>
            Retry
          </Button>
        </div>
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
