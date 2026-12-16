import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { spectatorApi } from '../api'

export const useJoinEvent = () => {
  const navigate = useNavigate()
  const [isJoining, setIsJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lookup = useCallback(async (code: string) => {
    if (!code.trim()) {
      setError('Please enter an event code.')
      return null
    }

    setIsJoining(true)
    setError(null)

    try {
      return await spectatorApi.getEventByCode(code.trim())
    } catch {
      setError('Event not found. Check the code and try again.')
      return null
    } finally {
      setIsJoining(false)
    }
  }, [])

  // Spectators - runners in a group race are watched from the group view
  const joinByCode = useCallback(async (code: string) => {
    const event = await lookup(code)
    if (!event) return

    if (event.groupId) {
      navigate(`/groups/${event.groupId}/units?runner=${event.id}`)
    } else {
      navigate(`/events/${event.id}/units`)
    }
  }, [lookup, navigate])

  // Runners joining a group race - continue to the usual event setup steps
  const joinAsRunner = useCallback(async (code: string) => {
    const event = await lookup(code)
    if (!event) return

    if (!event.groupId) {
      setError("This runner hasn't opened their event to other runners yet.")
      return
    }
    if (event.status !== 'Pending' && event.status !== 'Active') {
      setError('That runner has already wrapped up. Try someone else in the group.')
      return
    }

    navigate(`/events/new?groupCode=${encodeURIComponent(event.eventCode)}`)
  }, [lookup, navigate])

  return { joinByCode, joinAsRunner, isJoining, error, setError }
}
