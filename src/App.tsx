import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useAuth } from './features/auth/hooks/useAuth'
import { deepLinkPath } from './features/auth/appSignIn'
import { useActiveEventRedirect } from './features/events/hooks/useActiveEventRedirect'
import { locationSync } from './features/events/services/locationSync'
import { useAuthStore } from './features/auth/store/authStore'
import { AppLayout } from './shared/components/AppLayout'
import { HomePage } from './pages/HomePage'
import { SignInPage } from './pages/SignInPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { RouteBuilderPage } from './pages/RouteBuilderPage'
import { RoutesPage } from './pages/RoutesPage'
import { RouteDetailPage } from './pages/RouteDetailPage'
import { SharedRoutePage } from './pages/SharedRoutePage'
import { EventSetupPage } from './pages/EventSetupPage'
import { EventHostPage } from './pages/EventHostPage'
import { JoinEventPage } from './pages/JoinEventPage'
import { UnitSelectPage } from './pages/UnitSelectPage'
import { SpectatorPage } from './pages/SpectatorPage'
import { GroupSpectatorPage } from './pages/GroupSpectatorPage'
import { ReplayPage } from './pages/ReplayPage'
import { SeriesListPage } from './pages/SeriesListPage'
import { SeriesDetailPage } from './pages/SeriesDetailPage'
import { AddPastRunPage } from './pages/AddPastRunPage'
import { ManualRunPage } from './pages/ManualRunPage'
import { PastEventDetailPage } from './pages/PastEventDetailPage'
import { YouPage } from './pages/YouPage'
import { Browser } from '@capacitor/browser'
import { DemoPage } from './pages/DemoPage'
import { HapticsTestPage } from './pages/HapticsTestPage'

const AppRoutes = () => {
  const navigate = useNavigate()
  const { checkSession } = useAuth()
  const isSignedIn = useAuthStore((state) => state.isSignedIn)

  // Puts the runner back into a race still in progress once they're signed in
  useActiveEventRedirect()

  useEffect(() => {
    checkSession()
  }, [])

  // Sends any GPS points that didn't make it to the server last time
  useEffect(() => {
    if (isSignedIn) locationSync.start()
  }, [isSignedIn])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
  
    CapApp.addListener('appUrlOpen', async (event) => {
      const path = deepLinkPath(event.url)
  
      // Close the in-app browser if it's open
      try {
        await Browser.close()
      } catch {
        // Browser may already be closed
      }
  
      navigate(path)
    })
  
    return () => {
      CapApp.removeAllListeners()
    }
  }, [navigate])

  return (
    <Routes>
      {/* Public routes - no header, no auth */}
      <Route path="/" element={<HomePage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/join" element={<JoinEventPage />} />
      <Route path="/events/:id/units" element={<UnitSelectPage />} />
      <Route path="/events/:id/watch" element={<SpectatorPage />} />
      <Route path="/groups/:id/units" element={<UnitSelectPage />} />
      <Route path="/groups/:id/watch" element={<GroupSpectatorPage />} />
      <Route path="/events/:id/replay" element={<ReplayPage mode="event" />} />
      <Route path="/groups/:id/replay" element={<ReplayPage mode="group" />} />
      <Route path="/routes/shared/:id" element={<SharedRoutePage />} />
      <Route path="/demo" element={<DemoPage />} />
      <Route path="/haptics-test" element={<HapticsTestPage />} />

      {/* Authenticated routes - AppLayout provides AuthGuard + AppHeader */}
      <Route path="/you" element={<AppLayout><YouPage /></AppLayout>} />
      <Route path="/routes" element={<AppLayout><RoutesPage /></AppLayout>} />
      <Route path="/routes/:id" element={<AppLayout><RouteDetailPage /></AppLayout>} />
      <Route path="/events/new" element={<AppLayout><EventSetupPage /></AppLayout>} />
      <Route path="/events/past" element={<Navigate to="/series" replace />} />
      <Route path="/series" element={<AppLayout><SeriesListPage /></AppLayout>} />
      <Route path="/series/:id" element={<AppLayout><SeriesDetailPage /></AppLayout>} />
      <Route path="/series/:id/add" element={<AppLayout><AddPastRunPage /></AppLayout>} />
      <Route path="/runs/:id" element={<AppLayout><ManualRunPage /></AppLayout>} />
      <Route path="/events/past/:id" element={<AppLayout><PastEventDetailPage /></AppLayout>} />

      {/* Authenticated but full-screen - no tab bar */}
      <Route path="/route-builder" element={<AppLayout hideTabBar><RouteBuilderPage /></AppLayout>} />
      <Route path="/events/:id/host" element={<AppLayout hideTabBar><EventHostPage /></AppLayout>} />
      <Route path="/groups/join" element={<AppLayout hideTabBar><JoinEventPage asRunner /></AppLayout>} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}