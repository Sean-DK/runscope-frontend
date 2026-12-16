import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import { UpdatePrompt } from './shared/components/UpdatePrompt'
import './index.css'
import { App as CapApp } from '@capacitor/app'
import { debugLog } from './shared/utils/debugLog'

// Unregister any cached service workers when running as native app -
// the service worker interferes with API navigation in Capacitor's webview
if (Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((r) => {
      r.unregister()
    })
  })
}

if (Capacitor.isNativePlatform()) {
  CapApp.addListener('appStateChange', ({ isActive }) => {
    debugLog(`App state changed: ${isActive ? 'RESUMED (foreground)' : 'PAUSED (background/locked)'}`)
  })

  CapApp.addListener('resume', () => {
    debugLog('App RESUME event fired')
  })

  CapApp.addListener('pause', () => {
    debugLog('App PAUSE event fired')
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <UpdatePrompt />
  </React.StrictMode>
)