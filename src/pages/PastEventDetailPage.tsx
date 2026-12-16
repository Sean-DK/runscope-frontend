import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PastEventDetail } from '../features/events/components/PastEventDetail'
import { eventsApi } from '../features/events/api'
import { RaceEvent } from '../features/events/types'
import { hapticLight } from '../shared/utils/haptics'

export const PastEventDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [event, setEvent] = useState<RaceEvent | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    eventsApi.getByIdForReview(id)
      .then(setEvent)
      .catch(() => setError('Run not found.'))
      .finally(() => setIsLoading(false))
  }, [id])

  if (isLoading) {
    return (
      <div style={centerStyle}>
        <p style={{ color: '#94a3b8' }}>Loading run...</p>
      </div>
    )
  }

  if (error || !event) {
    return (
      <div style={centerStyle}>
        <p style={{ color: '#fca5a5', marginBottom: 16 }}>
          {error ?? 'Run not found.'}
        </p>
        <button onClick={() => {
            hapticLight()
            navigate('/series')
         }}
         style={backButtonStyle}>
          Back to Events
        </button>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, overflow: 'auto' }}>
      <PastEventDetail
        event={event}
        onMoved={(to) => setEvent({ ...event, seriesId: to.seriesId, seriesName: to.seriesName })}
      />
    </div>
  )
}

const centerStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#e2e8f0',
}

const backButtonStyle: React.CSSProperties = {
  padding: '10px 20px',
  borderRadius: 6,
  border: '1px solid #334155',
  backgroundColor: 'transparent',
  color: '#94a3b8',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
}