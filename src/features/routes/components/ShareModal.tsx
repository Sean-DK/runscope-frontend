import { useEffect, useRef, useState } from 'react'
import { Route } from '../types'
import { downloadGpx } from '../utils/gpxExport'
import { hapticLight } from '../../../shared/utils/haptics'
import { C, F, screenPad } from '../../../shared/ds'

interface ShareModalProps {
  route: Route
  onClose: () => void
}

export const ShareModal = ({ route, onClose }: ShareModalProps) => {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/routes/shared/${route.id}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      timerRef.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      const input = document.createElement('input')
      input.value = url
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      timerRef.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleDownloadGpx = () => {
    downloadGpx(route)
    onClose()
  }

  return (
    <div
      onClick={onClose}
      style={{
        position:       'fixed',
        inset:          0,
        zIndex:         100,
        background:     'rgba(0,0,0,0.6)',
        display:        'flex',
        alignItems:     'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width:         '100%',
          maxWidth:      480,
          background:    C.base,
          borderRadius:  '20px 20px 0 0',
          border:        `1px solid ${C.hairline}`,
          borderBottom:  'none',
          padding:       `20px ${screenPad}px 28px`,
          display:       'flex',
          flexDirection: 'column',
          gap:           16,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontFamily: F.display, fontSize: 18, fontWeight: 700, color: C.textPrimary, margin: 0 }}>
              Share route
            </p>
            <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '2px 0 0' }}>
              {route.name}
            </p>
          </div>
          <button
            onClick={() => {
              hapticLight()
              onClose()
            }}
            style={{
              background: 'none',
              border:     'none',
              color:      C.textTertiary,
              fontSize:   20,
              cursor:     'pointer',
              lineHeight: 1,
              padding:    2,
            }}
          >
            ✕
          </button>
        </div>

        {/* Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <ShareOption
            icon={<LinkIcon />}
            label={copied ? 'Copied!' : 'Copy link'}
            description="Anyone with the link can preview this route"
            onClick={() => {
              hapticLight()
              handleCopyLink()
            }}
            highlighted={copied}
          />
          <ShareOption
            icon={<DownloadIcon />}
            label="Download GPX"
            description="Import into Garmin, Strava, or other apps"
            onClick={() => {
              hapticLight()
              handleDownloadGpx()
            }}
          />
        </div>
      </div>
    </div>
  )
}

const ShareOption = ({
  icon,
  label,
  description,
  onClick,
  highlighted = false,
}: {
  icon:         React.ReactNode
  label:        string
  description:  string
  onClick:      () => void
  highlighted?: boolean
}) => (
  <button
    onClick={onClick}
    style={{
      display:        'flex',
      alignItems:     'center',
      gap:            14,
      padding:        '14px 16px',
      borderRadius:   14,
      border:         `1px solid ${highlighted ? C.volt : C.hairline}`,
      background:     highlighted ? 'rgba(200,249,78,0.08)' : C.surface,
      cursor:         'pointer',
      textAlign:      'left',
      width:          '100%',
      transition:     'border-color .15s, background-color .15s',
    }}
  >
    <div style={{
      width:          36,
      height:         36,
      borderRadius:   10,
      background:     C.elevated,
      display:        'flex',
      alignItems:     'center',
      justifyContent: 'center',
      flexShrink:     0,
    }}>
      {icon}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: highlighted ? C.volt : C.textPrimary }}>
        {label}
      </span>
      <span style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary }}>
        {description}
      </span>
    </div>
  </button>
)

const LinkIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={C.textPrimary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
)

const DownloadIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={C.textPrimary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
)