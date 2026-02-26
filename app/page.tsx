'use client'

import React, { useState, useCallback } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import {
  RiDashboardLine,
  RiCalendarEventLine,
  RiSettings3Line,
  RiTeamLine,
  RiTimeLine,
  RiCheckboxCircleLine,
  RiAlertLine,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiLinkM,
  RiSlackLine,
  RiUserLine,
  RiLoader4Line,
  RiPlayCircleLine,
  RiFileTextLine,
  RiTerminalLine,
  RiCloseLine,
  RiArrowRightLine,
  RiCalendarCheckLine,
  RiVideoLine,
  RiNotificationLine,
  RiListCheck2,
  RiErrorWarningLine,
  RiFlagLine,
  RiLightbulbLine,
  RiClipboardLine,
  RiCheckLine,
  RiAddLine,
} from 'react-icons/ri'

// ============================================================
// CONSTANTS
// ============================================================

const MEETING_WORKFLOW_MANAGER_ID = '69a06c351f45ca6c05d394a7'
const CALENDAR_READER_AGENT_ID = '69a06c18ac5c576d39b890f5'
const TEAMS_SESSION_AGENT_ID = '69a06c19d48649433b1a514b'
const SLACK_NOTIFIER_AGENT_ID = '69a06c1ab03cd3703a6344dc'
const MEETING_SUMMARY_AGENT_ID = '69a06c36d48649433b1a514d'

const AGENTS = [
  { id: MEETING_WORKFLOW_MANAGER_ID, name: 'Workflow Manager', desc: 'Orchestrates meeting processing' },
  { id: CALENDAR_READER_AGENT_ID, name: 'Calendar Reader', desc: 'Reads calendar events' },
  { id: TEAMS_SESSION_AGENT_ID, name: 'Teams Session', desc: 'Creates Teams meetings' },
  { id: SLACK_NOTIFIER_AGENT_ID, name: 'Slack Notifier', desc: 'Sends Slack reminders' },
  { id: MEETING_SUMMARY_AGENT_ID, name: 'Meeting Summary', desc: 'Generates meeting summaries' },
]

// ============================================================
// TYPES
// ============================================================

interface Meeting {
  id: string
  title: string
  dateTime: string
  attendeeCount: number
  status: 'pending' | 'processed' | 'summarized'
  attendees: string[]
  calendarId: string
  slackChannel: string
  teamName: string
  teamsChannel: string
  workflowResult?: WorkflowResult
  summaryResult?: SummaryResult
}

interface WorkflowResult {
  calendar_status?: string
  teams_status?: string
  slack_status?: string
  meeting_title?: string
  meeting_time?: string
  attendees?: string[]
  teams_link?: string
  slack_channel?: string
  overall_status?: string
}

interface SummaryResult {
  meeting_title?: string
  meeting_date?: string
  participants?: string[]
  key_decisions?: string[]
  action_items?: ActionItem[]
  blockers?: string[]
  discussion_highlights?: string[]
  summary?: string
  status?: string
}

interface ActionItem {
  task?: string
  owner?: string
  deadline?: string
}

interface ActivityEntry {
  id: string
  timestamp: string
  action: string
  agent: string
  status: 'success' | 'error' | 'pending'
  detail?: string
}

interface Settings {
  defaultSlackChannel: string
  defaultCalendarId: string
  reminderTiming: string
  defaultTeamName: string
  defaultTeamsChannel: string
}

// ============================================================
// HELPERS
// ============================================================

function parseAgentResult(result: AIAgentResponse): Record<string, any> {
  if (!result.success || !result.response) return {}

  const raw = result.response.result

  if (raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length > 0) {
    const keys = Object.keys(raw)
    if (keys.some(k => ['calendar_status', 'meeting_title', 'event_title', 'teams_meeting_link', 'channel_name', 'key_decisions', 'summary', 'overall_status', 'teams_status', 'slack_status', 'action_items', 'blockers', 'discussion_highlights', 'participants', 'meeting_date', 'teams_link', 'reminder_sent', 'note_prompt_sent', 'tagged_users', 'message_content'].includes(k))) {
      return raw
    }
  }

  if (result.raw_response) {
    const parsed = parseLLMJson(result.raw_response)
    if (parsed && typeof parsed === 'object' && !parsed.error) {
      return parsed
    }
  }

  if (typeof raw === 'string') {
    const parsed = parseLLMJson(raw)
    if (parsed && typeof parsed === 'object' && !parsed.error) {
      return parsed
    }
  }

  if (result.response.message) {
    const parsed = parseLLMJson(result.response.message)
    if (parsed && typeof parsed === 'object' && !parsed.error) {
      return parsed
    }
  }

  return raw || {}
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function formatDateTime(dt: string): string {
  try {
    const d = new Date(dt)
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dt
  }
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

// ============================================================
// SAMPLE DATA
// ============================================================

const sampleWorkflowResult: WorkflowResult = {
  calendar_status: 'Event confirmed and synced',
  teams_status: 'Teams meeting link created',
  slack_status: 'Reminder sent to #frontend-standup',
  meeting_title: 'Daily Standup - Frontend Team',
  meeting_time: '2026-02-27T09:00:00',
  attendees: ['alice@company.com', 'bob@company.com', 'carol@company.com', 'dave@company.com', 'eve@company.com'],
  teams_link: 'https://teams.microsoft.com/l/meetup-join/abc123',
  slack_channel: '#frontend-standup',
  overall_status: 'success',
}

const sampleSummaryResult: SummaryResult = {
  meeting_title: 'Daily Standup - Frontend Team',
  meeting_date: '2026-02-27',
  participants: ['Alice Chen', 'Bob Martinez', 'Carol Wu', 'Dave Johnson', 'Eve Thompson'],
  key_decisions: [
    'Migrate component library to v3 by end of sprint',
    'Adopt new design tokens from brand refresh',
    'Schedule accessibility audit for next week',
  ],
  action_items: [
    { task: 'Update Button component to use new tokens', owner: 'Alice Chen', deadline: '2026-03-01' },
    { task: 'Fix responsive layout issues on dashboard', owner: 'Bob Martinez', deadline: '2026-02-28' },
    { task: 'Write unit tests for form validation hooks', owner: 'Carol Wu', deadline: '2026-03-02' },
    { task: 'Review and merge PR #482 for auth flow', owner: 'Dave Johnson', deadline: '2026-02-27' },
  ],
  blockers: [
    'API endpoint for user preferences returns 500 intermittently',
    'Design specs for mobile nav not finalized yet',
  ],
  discussion_highlights: [
    'Team discussed trade-offs between SSR and CSR for the new landing page',
    'Eve presented performance benchmarks showing 40% improvement after lazy loading',
    'Agreed to pair-program on the complex state management refactor',
  ],
  summary: 'The frontend team covered sprint progress, resolved the component library migration timeline, and identified two key blockers. Performance improvements from lazy loading were highlighted as a significant win. The team is on track for the sprint goals with minor adjustments to deadlines.',
  status: 'success',
}

const sampleActivityLog: ActivityEntry[] = [
  { id: 'a1', timestamp: '2026-02-27T08:55:00', action: 'Calendar event confirmed', agent: 'Calendar Reader', status: 'success', detail: 'Daily Standup - Frontend Team' },
  { id: 'a2', timestamp: '2026-02-27T08:55:12', action: 'Teams meeting link generated', agent: 'Teams Session', status: 'success', detail: 'Link created for Frontend Team channel' },
  { id: 'a3', timestamp: '2026-02-27T08:55:20', action: 'Slack reminder sent', agent: 'Slack Notifier', status: 'success', detail: 'Posted to #frontend-standup' },
  { id: 'a4', timestamp: '2026-02-27T09:32:00', action: 'Meeting summary generated', agent: 'Meeting Summary', status: 'success', detail: '3 key decisions, 4 action items, 2 blockers' },
]

// ============================================================
// ERROR BOUNDARY
// ============================================================

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ============================================================
// INLINE COMPONENTS
// ============================================================

function StatusBadge({ status }: { status: 'pending' | 'processed' | 'summarized' }) {
  if (status === 'pending') {
    return <Badge variant="secondary" className="font-mono text-[10px] uppercase tracking-wider">Pending</Badge>
  }
  if (status === 'processed') {
    return <Badge className="bg-accent text-accent-foreground font-mono text-[10px] uppercase tracking-wider">Processed</Badge>
  }
  return <Badge className="bg-primary text-primary-foreground font-mono text-[10px] uppercase tracking-wider">Summarized</Badge>
}

function AgentStatusDot({ isActive }: { isActive: boolean }) {
  return (
    <span className={`inline-block w-2 h-2 ${isActive ? 'bg-accent animate-pulse' : 'bg-muted-foreground/40'}`} />
  )
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-4 flex items-center gap-3">
        <div className="p-2 bg-secondary text-accent">{icon}</div>
        <div>
          <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">{label}</p>
          <p className="text-lg font-bold font-mono">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function CollapsibleSection({
  title,
  icon,
  children,
  defaultOpen = false,
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button className="flex items-center justify-between w-full p-3 bg-secondary hover:bg-muted transition-colors text-left">
          <span className="flex items-center gap-2 text-xs font-semibold font-mono uppercase tracking-wider">
            {icon}
            {title}
          </span>
          {open ? <RiArrowUpSLine className="w-4 h-4" /> : <RiArrowDownSLine className="w-4 h-4" />}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border">
        <div className="p-4">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function Page() {
  const [activeView, setActiveView] = useState<'dashboard' | 'meeting-detail' | 'settings'>('dashboard')
  const [sampleDataOn, setSampleDataOn] = useState(false)

  const [meetings, setMeetings] = useState<Meeting[]>([
    {
      id: '1',
      title: 'Daily Standup - Frontend Team',
      dateTime: '2026-02-27T09:00:00',
      attendeeCount: 5,
      status: 'pending',
      attendees: ['alice@company.com', 'bob@company.com', 'carol@company.com', 'dave@company.com', 'eve@company.com'],
      calendarId: 'primary',
      slackChannel: '#frontend-standup',
      teamName: 'Engineering',
      teamsChannel: 'Frontend',
    },
    {
      id: '2',
      title: 'Sprint Retrospective',
      dateTime: '2026-02-27T14:00:00',
      attendeeCount: 8,
      status: 'pending',
      attendees: ['team@company.com'],
      calendarId: 'primary',
      slackChannel: '#retro',
      teamName: 'Engineering',
      teamsChannel: 'General',
    },
    {
      id: '3',
      title: 'Backend Architecture Review',
      dateTime: '2026-02-28T10:30:00',
      attendeeCount: 4,
      status: 'pending',
      attendees: ['backend-team@company.com'],
      calendarId: 'primary',
      slackChannel: '#backend',
      teamName: 'Engineering',
      teamsChannel: 'Backend',
    },
  ])

  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null)
  const [processingMeetingId, setProcessingMeetingId] = useState<string | null>(null)
  const [generatingSummary, setGeneratingSummary] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([])

  const [settings, setSettings] = useState<Settings>({
    defaultSlackChannel: '#standup',
    defaultCalendarId: 'primary',
    reminderTiming: '15',
    defaultTeamName: 'Engineering',
    defaultTeamsChannel: 'General',
  })

  const [showNewMeetingForm, setShowNewMeetingForm] = useState(false)
  const [newMeeting, setNewMeeting] = useState({
    title: '',
    dateTime: '',
    attendees: '',
    calendarId: 'primary',
    slackChannel: '#standup',
    teamName: 'Engineering',
    teamsChannel: 'General',
  })

  const displayMeetings = sampleDataOn
    ? meetings.map(m =>
        m.id === '1'
          ? { ...m, status: 'summarized' as const, workflowResult: sampleWorkflowResult, summaryResult: sampleSummaryResult }
          : m.id === '2'
          ? { ...m, status: 'processed' as const, workflowResult: { ...sampleWorkflowResult, meeting_title: 'Sprint Retrospective', slack_channel: '#retro' } }
          : m
      )
    : meetings

  const displayActivity = sampleDataOn ? sampleActivityLog : activityLog
  const displaySelected = selectedMeetingId ? displayMeetings.find(m => m.id === selectedMeetingId) ?? null : null

  const meetingsThisWeek = displayMeetings.length
  const summariesGenerated = displayMeetings.filter(m => m.status === 'summarized').length
  const processedCount = displayMeetings.filter(m => m.status === 'processed' || m.status === 'summarized').length

  const addActivity = useCallback((action: string, agent: string, status: 'success' | 'error' | 'pending', detail?: string) => {
    setActivityLog(prev => [
      { id: generateId(), timestamp: new Date().toISOString(), action, agent, status, detail },
      ...prev,
    ])
  }, [])

  const handleProcessMeeting = useCallback(async (meeting: Meeting) => {
    setProcessingMeetingId(meeting.id)
    setActiveAgentId(MEETING_WORKFLOW_MANAGER_ID)
    setErrorMsg(null)
    addActivity('Processing meeting...', 'Workflow Manager', 'pending', meeting.title)

    try {
      const message = `Process meeting: ${meeting.title}. Calendar ID: ${meeting.calendarId}. Slack channel: ${meeting.slackChannel}. Team: ${meeting.teamName}, Channel: ${meeting.teamsChannel}. Attendees: ${meeting.attendees.join(', ')}.`
      const result = await callAIAgent(message, MEETING_WORKFLOW_MANAGER_ID)
      const data = parseAgentResult(result)

      if (result.success) {
        setMeetings(prev =>
          prev.map(m =>
            m.id === meeting.id
              ? { ...m, status: 'processed' as const, workflowResult: data as WorkflowResult }
              : m
          )
        )
        addActivity('Calendar event confirmed', 'Calendar Reader', 'success', data?.calendar_status ?? 'Done')
        addActivity('Teams meeting link generated', 'Teams Session', 'success', data?.teams_link ?? 'Link created')
        addActivity('Slack reminder sent', 'Slack Notifier', 'success', data?.slack_channel ?? meeting.slackChannel)
        addActivity('Meeting processed successfully', 'Workflow Manager', 'success', data?.overall_status ?? 'Complete')
      } else {
        setErrorMsg(result.error ?? 'Failed to process meeting')
        addActivity('Meeting processing failed', 'Workflow Manager', 'error', result.error ?? 'Unknown error')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error'
      setErrorMsg(msg)
      addActivity('Meeting processing failed', 'Workflow Manager', 'error', msg)
    } finally {
      setProcessingMeetingId(null)
      setActiveAgentId(null)
    }
  }, [addActivity])

  const handleGenerateSummary = useCallback(async (meeting: Meeting) => {
    setGeneratingSummary(true)
    setActiveAgentId(MEETING_SUMMARY_AGENT_ID)
    setErrorMsg(null)
    addActivity('Generating meeting summary...', 'Meeting Summary', 'pending', meeting.title)

    try {
      const meetingDate = meeting.dateTime.split('T')[0] ?? ''
      const message = `Generate summary for meeting: ${meeting.title}. Slack channel: ${meeting.slackChannel}. Meeting date: ${meetingDate}. Attendees: ${meeting.attendees.join(', ')}.`
      const result = await callAIAgent(message, MEETING_SUMMARY_AGENT_ID)
      const data = parseAgentResult(result)

      if (result.success) {
        setMeetings(prev =>
          prev.map(m =>
            m.id === meeting.id
              ? { ...m, status: 'summarized' as const, summaryResult: data as SummaryResult }
              : m
          )
        )
        const decisionsCount = Array.isArray(data?.key_decisions) ? data.key_decisions.length : 0
        const actionsCount = Array.isArray(data?.action_items) ? data.action_items.length : 0
        const blockersCount = Array.isArray(data?.blockers) ? data.blockers.length : 0
        addActivity('Meeting summary generated', 'Meeting Summary', 'success', `${decisionsCount} decisions, ${actionsCount} actions, ${blockersCount} blockers`)
      } else {
        setErrorMsg(result.error ?? 'Failed to generate summary')
        addActivity('Summary generation failed', 'Meeting Summary', 'error', result.error ?? 'Unknown error')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error'
      setErrorMsg(msg)
      addActivity('Summary generation failed', 'Meeting Summary', 'error', msg)
    } finally {
      setGeneratingSummary(false)
      setActiveAgentId(null)
    }
  }, [addActivity])

  const handleCopyToClipboard = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      // silent fallback
    }
  }, [])

  const formatSummaryText = useCallback((summary: SummaryResult): string => {
    const lines: string[] = []
    lines.push(`# ${summary?.meeting_title ?? 'Meeting Summary'}`)
    lines.push(`Date: ${summary?.meeting_date ?? 'N/A'}`)
    lines.push('')
    if (Array.isArray(summary?.participants) && summary.participants.length > 0) {
      lines.push('## Participants')
      summary.participants.forEach(p => lines.push(`- ${p}`))
      lines.push('')
    }
    if (summary?.summary) {
      lines.push('## Summary')
      lines.push(summary.summary)
      lines.push('')
    }
    if (Array.isArray(summary?.key_decisions) && summary.key_decisions.length > 0) {
      lines.push('## Key Decisions')
      summary.key_decisions.forEach(d => lines.push(`- ${d}`))
      lines.push('')
    }
    if (Array.isArray(summary?.action_items) && summary.action_items.length > 0) {
      lines.push('## Action Items')
      summary.action_items.forEach(item => {
        lines.push(`- ${item?.task ?? 'Task'} | Owner: ${item?.owner ?? 'TBD'} | Deadline: ${item?.deadline ?? 'TBD'}`)
      })
      lines.push('')
    }
    if (Array.isArray(summary?.blockers) && summary.blockers.length > 0) {
      lines.push('## Blockers')
      summary.blockers.forEach(b => lines.push(`- ${b}`))
      lines.push('')
    }
    if (Array.isArray(summary?.discussion_highlights) && summary.discussion_highlights.length > 0) {
      lines.push('## Discussion Highlights')
      summary.discussion_highlights.forEach(h => lines.push(`- ${h}`))
    }
    return lines.join('\n')
  }, [])

  const handleAddMeeting = useCallback(() => {
    if (!newMeeting.title || !newMeeting.dateTime) return
    const attendeesList = newMeeting.attendees.split(',').map(a => a.trim()).filter(Boolean)
    const meeting: Meeting = {
      id: generateId(),
      title: newMeeting.title,
      dateTime: newMeeting.dateTime,
      attendeeCount: attendeesList.length || 1,
      status: 'pending',
      attendees: attendeesList.length > 0 ? attendeesList : ['team@company.com'],
      calendarId: newMeeting.calendarId || settings.defaultCalendarId,
      slackChannel: newMeeting.slackChannel || settings.defaultSlackChannel,
      teamName: newMeeting.teamName || settings.defaultTeamName,
      teamsChannel: newMeeting.teamsChannel || settings.defaultTeamsChannel,
    }
    setMeetings(prev => [...prev, meeting])
    setNewMeeting({ title: '', dateTime: '', attendees: '', calendarId: 'primary', slackChannel: '#standup', teamName: 'Engineering', teamsChannel: 'General' })
    setShowNewMeetingForm(false)
  }, [newMeeting, settings])

  // ==== DASHBOARD ====
  function renderDashboard() {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard icon={<RiCalendarEventLine className="w-5 h-5" />} label="Meetings This Week" value={meetingsThisWeek} />
          <StatCard icon={<RiFileTextLine className="w-5 h-5" />} label="Summaries Generated" value={summariesGenerated} />
          <StatCard icon={<RiCheckboxCircleLine className="w-5 h-5" />} label="Meetings Processed" value={processedCount} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <RiCalendarEventLine className="w-4 h-4" />
                Upcoming Meetings
              </h2>
              <Button onClick={() => setShowNewMeetingForm(!showNewMeetingForm)} variant="outline" className="h-8 text-xs font-mono uppercase tracking-wider">
                <RiAddLine className="w-3 h-3 mr-1" />
                New
              </Button>
            </div>

            {showNewMeetingForm && (
              <Card className="bg-card border-border">
                <CardContent className="p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Title *</Label>
                      <Input placeholder="Meeting title" value={newMeeting.title} onChange={e => setNewMeeting(prev => ({ ...prev, title: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Date & Time *</Label>
                      <Input type="datetime-local" value={newMeeting.dateTime} onChange={e => setNewMeeting(prev => ({ ...prev, dateTime: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Attendees (comma-sep)</Label>
                      <Input placeholder="alice@co.com, bob@co.com" value={newMeeting.attendees} onChange={e => setNewMeeting(prev => ({ ...prev, attendees: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Slack Channel</Label>
                      <Input placeholder="#standup" value={newMeeting.slackChannel} onChange={e => setNewMeeting(prev => ({ ...prev, slackChannel: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Team Name</Label>
                      <Input placeholder="Engineering" value={newMeeting.teamName} onChange={e => setNewMeeting(prev => ({ ...prev, teamName: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Teams Channel</Label>
                      <Input placeholder="General" value={newMeeting.teamsChannel} onChange={e => setNewMeeting(prev => ({ ...prev, teamsChannel: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button onClick={handleAddMeeting} disabled={!newMeeting.title || !newMeeting.dateTime} className="h-8 text-xs font-mono uppercase tracking-wider">Add Meeting</Button>
                    <Button onClick={() => setShowNewMeetingForm(false)} variant="outline" className="h-8 text-xs font-mono uppercase tracking-wider">Cancel</Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {displayMeetings.map(meeting => (
              <Card key={meeting.id} className="bg-card border-border hover:border-primary/40 transition-colors">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="font-semibold text-sm truncate">{meeting.title}</h3>
                        <StatusBadge status={meeting.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground font-mono">
                        <span className="flex items-center gap-1"><RiTimeLine className="w-3 h-3" />{formatDateTime(meeting.dateTime)}</span>
                        <span className="flex items-center gap-1"><RiTeamLine className="w-3 h-3" />{meeting.attendeeCount}</span>
                        <span className="flex items-center gap-1"><RiSlackLine className="w-3 h-3" />{meeting.slackChannel}</span>
                      </div>
                      {meeting.status !== 'pending' && meeting.workflowResult?.teams_link && (
                        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-accent font-mono">
                          <RiLinkM className="w-3 h-3 shrink-0" />
                          <a href={meeting.workflowResult.teams_link} target="_blank" rel="noopener noreferrer" className="underline hover:text-primary truncate">{meeting.workflowResult.teams_link}</a>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 shrink-0">
                      {meeting.status === 'pending' && (
                        <Button onClick={() => handleProcessMeeting(meeting)} disabled={processingMeetingId === meeting.id} className="h-8 text-xs font-mono uppercase tracking-wider">
                          {processingMeetingId === meeting.id ? <><RiLoader4Line className="w-3 h-3 mr-1 animate-spin" />Working</> : <><RiPlayCircleLine className="w-3 h-3 mr-1" />Process</>}
                        </Button>
                      )}
                      {(meeting.status === 'processed' || meeting.status === 'summarized') && (
                        <Button onClick={() => { setSelectedMeetingId(meeting.id); setActiveView('meeting-detail') }} variant="outline" className="h-8 text-xs font-mono uppercase tracking-wider">
                          <RiArrowRightLine className="w-3 h-3 mr-1" />View
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {displayMeetings.length === 0 && (
              <Card className="bg-card border-border">
                <CardContent className="p-8 text-center text-muted-foreground">
                  <RiCalendarEventLine className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-mono">No meetings yet. Add one above to get started.</p>
                </CardContent>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <RiTerminalLine className="w-4 h-4" />
              Activity Log
            </h2>
            <Card className="bg-card border-border">
              <ScrollArea className="h-[420px]">
                <CardContent className="p-0">
                  {displayActivity.length === 0 ? (
                    <div className="p-6 text-center text-muted-foreground">
                      <RiTerminalLine className="w-6 h-6 mx-auto mb-2 opacity-50" />
                      <p className="text-xs font-mono">No activity yet. Process a meeting to see agent logs here.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {displayActivity.map(entry => (
                        <div key={entry.id} className="p-3 hover:bg-secondary/50 transition-colors">
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5">
                              {entry.status === 'success' && <RiCheckboxCircleLine className="w-3.5 h-3.5 text-accent" />}
                              {entry.status === 'error' && <RiAlertLine className="w-3.5 h-3.5 text-destructive" />}
                              {entry.status === 'pending' && <RiLoader4Line className="w-3.5 h-3.5 text-primary animate-spin" />}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold truncate">{entry.action}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] font-mono text-muted-foreground">{entry.agent}</span>
                                {entry.detail && <span className="text-[10px] font-mono text-muted-foreground truncate">| {entry.detail}</span>}
                              </div>
                              <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{formatDateTime(entry.timestamp)}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </ScrollArea>
            </Card>
          </div>
        </div>

        {errorMsg && (
          <Card className="bg-destructive/10 border-destructive/30">
            <CardContent className="p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RiErrorWarningLine className="w-4 h-4 text-destructive" />
                <p className="text-sm text-destructive">{errorMsg}</p>
              </div>
              <Button variant="outline" onClick={() => setErrorMsg(null)} className="h-7 text-xs border-destructive/30 text-destructive">
                <RiCloseLine className="w-3 h-3" />
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  // ==== MEETING DETAIL ====
  function renderMeetingDetail() {
    const meeting = displaySelected
    if (!meeting) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <RiCalendarEventLine className="w-10 h-10 mb-3 opacity-50" />
          <p className="text-sm font-mono">No meeting selected</p>
          <Button onClick={() => setActiveView('dashboard')} variant="outline" className="mt-4 text-xs font-mono uppercase tracking-wider">
            Back to Dashboard
          </Button>
        </div>
      )
    }

    const workflow = meeting.workflowResult ?? {}
    const summary = meeting.summaryResult

    return (
      <div className="space-y-6">
        <Button onClick={() => setActiveView('dashboard')} variant="outline" className="h-8 text-xs font-mono uppercase tracking-wider">
          <RiArrowRightLine className="w-3 h-3 mr-1 rotate-180" /> Dashboard
        </Button>

        <Card className="bg-card border-border">
          <CardContent className="p-5">
            <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2 flex-wrap">
                  <h1 className="text-lg font-bold font-mono">{meeting.title}</h1>
                  <StatusBadge status={meeting.status} />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground font-mono">
                  <span className="flex items-center gap-1"><RiTimeLine className="w-3 h-3" />{formatDateTime(meeting.dateTime)}</span>
                  <span className="flex items-center gap-1"><RiTeamLine className="w-3 h-3" />{meeting.attendeeCount} attendees</span>
                  <span className="flex items-center gap-1"><RiSlackLine className="w-3 h-3" />{meeting.slackChannel}</span>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                {meeting.status === 'pending' && (
                  <Button onClick={() => handleProcessMeeting(meeting)} disabled={processingMeetingId === meeting.id} className="h-9 text-xs font-mono uppercase tracking-wider">
                    {processingMeetingId === meeting.id ? <><RiLoader4Line className="w-3.5 h-3.5 mr-1.5 animate-spin" />Processing</> : <><RiPlayCircleLine className="w-3.5 h-3.5 mr-1.5" />Process Meeting</>}
                  </Button>
                )}
                {meeting.status === 'processed' && (
                  <Button onClick={() => handleGenerateSummary(meeting)} disabled={generatingSummary} className="h-9 text-xs font-mono uppercase tracking-wider">
                    {generatingSummary ? <><RiLoader4Line className="w-3.5 h-3.5 mr-1.5 animate-spin" />Generating</> : <><RiFileTextLine className="w-3.5 h-3.5 mr-1.5" />Generate Summary</>}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {meeting.status !== 'pending' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <RiCalendarCheckLine className="w-4 h-4 text-accent" />
                  <h3 className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Calendar</h3>
                </div>
                <p className="text-sm">{workflow?.calendar_status ?? 'Synced'}</p>
              </CardContent>
            </Card>
            <Card className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <RiVideoLine className="w-4 h-4 text-accent" />
                  <h3 className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Teams</h3>
                </div>
                <p className="text-sm">{workflow?.teams_status ?? 'Meeting created'}</p>
                {workflow?.teams_link && (
                  <a href={workflow.teams_link} target="_blank" rel="noopener noreferrer" className="text-[11px] text-accent font-mono underline mt-1 block truncate">{workflow.teams_link}</a>
                )}
              </CardContent>
            </Card>
            <Card className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <RiNotificationLine className="w-4 h-4 text-accent" />
                  <h3 className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Slack</h3>
                </div>
                <p className="text-sm">{workflow?.slack_status ?? 'Notified'}</p>
                <p className="text-[11px] text-muted-foreground font-mono mt-1">{workflow?.slack_channel ?? meeting.slackChannel}</p>
              </CardContent>
            </Card>
          </div>
        )}

        <Card className="bg-card border-border">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <RiTeamLine className="w-4 h-4" /> Attendees
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="flex flex-wrap gap-2">
              {Array.isArray(workflow?.attendees) && workflow.attendees.length > 0
                ? workflow.attendees.map((a, i) => <Badge key={i} variant="secondary" className="font-mono text-xs">{a}</Badge>)
                : meeting.attendees.map((a, i) => <Badge key={i} variant="secondary" className="font-mono text-xs">{a}</Badge>)
              }
            </div>
          </CardContent>
        </Card>

        {summary && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <RiFileTextLine className="w-4 h-4" /> Meeting Summary
              </h2>
              <Button onClick={() => handleCopyToClipboard(formatSummaryText(summary), 'full-summary')} variant="outline" className="h-8 text-xs font-mono uppercase tracking-wider">
                {copiedId === 'full-summary' ? <><RiCheckLine className="w-3 h-3 mr-1 text-accent" />Copied</> : <><RiClipboardLine className="w-3 h-3 mr-1" />Copy All</>}
              </Button>
            </div>

            {summary.summary && (
              <Card className="bg-card border-border">
                <CardContent className="p-4">{renderMarkdown(summary.summary)}</CardContent>
              </Card>
            )}

            {Array.isArray(summary?.participants) && summary.participants.length > 0 && (
              <CollapsibleSection title="Participants" icon={<RiTeamLine className="w-4 h-4" />} defaultOpen>
                <div className="flex flex-wrap gap-2">
                  {summary.participants.map((p, i) => <Badge key={i} variant="secondary" className="font-mono text-xs">{p}</Badge>)}
                </div>
              </CollapsibleSection>
            )}

            {Array.isArray(summary?.key_decisions) && summary.key_decisions.length > 0 && (
              <CollapsibleSection title={`Key Decisions (${summary.key_decisions.length})`} icon={<RiLightbulbLine className="w-4 h-4 text-primary" />} defaultOpen>
                <ul className="space-y-2">
                  {summary.key_decisions.map((d, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <RiCheckboxCircleLine className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleSection>
            )}

            {Array.isArray(summary?.action_items) && summary.action_items.length > 0 && (
              <CollapsibleSection title={`Action Items (${summary.action_items.length})`} icon={<RiListCheck2 className="w-4 h-4 text-accent" />} defaultOpen>
                <div className="space-y-2">
                  {summary.action_items.map((item, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-secondary/50">
                      <RiCheckboxCircleLine className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{item?.task ?? 'No task description'}</p>
                        <div className="flex flex-wrap items-center gap-3 mt-1">
                          <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                            <RiUserLine className="w-3 h-3" />{item?.owner ?? 'Unassigned'}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                            <RiTimeLine className="w-3 h-3" />{item?.deadline ?? 'No deadline'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleSection>
            )}

            {Array.isArray(summary?.blockers) && summary.blockers.length > 0 && (
              <CollapsibleSection title={`Blockers (${summary.blockers.length})`} icon={<RiFlagLine className="w-4 h-4 text-destructive" />} defaultOpen>
                <ul className="space-y-2">
                  {summary.blockers.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <RiAlertLine className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleSection>
            )}

            {Array.isArray(summary?.discussion_highlights) && summary.discussion_highlights.length > 0 && (
              <CollapsibleSection title={`Discussion Highlights (${summary.discussion_highlights.length})`} icon={<RiLightbulbLine className="w-4 h-4" />}>
                <ul className="space-y-2">
                  {summary.discussion_highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <RiArrowRightLine className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleSection>
            )}

            <div className="flex items-center gap-4 text-[11px] text-muted-foreground font-mono">
              {summary.meeting_date && <span className="flex items-center gap-1"><RiCalendarEventLine className="w-3 h-3" />{summary.meeting_date}</span>}
              {summary.status && <Badge variant="secondary" className="font-mono text-[10px] uppercase">{summary.status}</Badge>}
            </div>
          </div>
        )}

        {meeting.status === 'processed' && !summary && (
          <Card className="bg-card border-border border-dashed">
            <CardContent className="p-8 text-center">
              <RiFileTextLine className="w-8 h-8 mx-auto mb-3 text-muted-foreground opacity-60" />
              <p className="text-sm text-muted-foreground font-mono mb-4">Meeting processed. Generate a summary to see key decisions, action items, and blockers.</p>
              <Button onClick={() => handleGenerateSummary(meeting)} disabled={generatingSummary} className="text-xs font-mono uppercase tracking-wider">
                {generatingSummary ? <><RiLoader4Line className="w-3.5 h-3.5 mr-1.5 animate-spin" />Generating</> : <><RiFileTextLine className="w-3.5 h-3.5 mr-1.5" />Generate Summary</>}
              </Button>
            </CardContent>
          </Card>
        )}

        {errorMsg && (
          <Card className="bg-destructive/10 border-destructive/30">
            <CardContent className="p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RiErrorWarningLine className="w-4 h-4 text-destructive" />
                <p className="text-sm text-destructive">{errorMsg}</p>
              </div>
              <Button variant="outline" onClick={() => setErrorMsg(null)} className="h-7 text-xs border-destructive/30 text-destructive">Dismiss</Button>
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  // ==== SETTINGS ====
  function renderSettings() {
    return (
      <div className="max-w-2xl space-y-6">
        <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <RiSettings3Line className="w-4 h-4" /> Configuration
        </h2>

        <Card className="bg-card border-border">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Slack Defaults</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Default Slack Channel</Label>
              <Input value={settings.defaultSlackChannel} onChange={e => setSettings(prev => ({ ...prev, defaultSlackChannel: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" placeholder="#standup" />
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Reminder Timing</Label>
              <select value={settings.reminderTiming} onChange={e => setSettings(prev => ({ ...prev, reminderTiming: e.target.value }))} className="w-full mt-1 p-2 h-9 bg-secondary border border-border text-foreground text-sm font-mono focus:outline-none focus:ring-1 focus:ring-ring">
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Calendar Defaults</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Default Calendar ID</Label>
              <Input value={settings.defaultCalendarId} onChange={e => setSettings(prev => ({ ...prev, defaultCalendarId: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" placeholder="primary" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Microsoft Teams Defaults</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Default Team Name</Label>
              <Input value={settings.defaultTeamName} onChange={e => setSettings(prev => ({ ...prev, defaultTeamName: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" placeholder="Engineering" />
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Default Teams Channel</Label>
              <Input value={settings.defaultTeamsChannel} onChange={e => setSettings(prev => ({ ...prev, defaultTeamsChannel: e.target.value }))} className="bg-secondary border-border text-foreground mt-1 h-9" placeholder="General" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-mono">Settings are saved in-memory and used when creating new meetings. They will reset on page refresh.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ==== MAIN RENDER ====
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground font-sans flex flex-col">
        <header className="border-b border-border bg-card sticky top-0 z-50">
          <div className="flex items-center justify-between px-4 h-12">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <RiTerminalLine className="w-5 h-5 text-primary" />
                <span className="font-mono font-bold text-sm tracking-wider">DEVSTANDUP</span>
              </div>
              <Separator orientation="vertical" className="h-5" />
              <span className="text-[11px] text-muted-foreground font-mono hidden sm:inline">Meeting Workflow Assistant</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-[11px] font-mono text-muted-foreground cursor-pointer">Sample Data</Label>
                <Switch id="sample-toggle" checked={sampleDataOn} onCheckedChange={setSampleDataOn} />
              </div>
              <Separator orientation="vertical" className="h-5" />
              <div className="w-7 h-7 bg-primary flex items-center justify-center">
                <RiUserLine className="w-4 h-4 text-primary-foreground" />
              </div>
            </div>
          </div>
        </header>

        <div className="flex flex-1 overflow-hidden">
          <aside className="w-48 border-r border-border bg-card shrink-0 hidden md:flex flex-col">
            <nav className="flex-1 py-2">
              <button onClick={() => setActiveView('dashboard')} className={`w-full flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${activeView === 'dashboard' ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'}`}>
                <RiDashboardLine className="w-4 h-4" /> Dashboard
              </button>
              <button onClick={() => setActiveView('meeting-detail')} className={`w-full flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${activeView === 'meeting-detail' ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'}`}>
                <RiCalendarEventLine className="w-4 h-4" /> Meetings
              </button>
              <button onClick={() => setActiveView('settings')} className={`w-full flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${activeView === 'settings' ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'}`}>
                <RiSettings3Line className="w-4 h-4" /> Settings
              </button>
            </nav>

            <div className="border-t border-border p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-2">Agents</p>
              <div className="space-y-1.5">
                {AGENTS.map(agent => (
                  <div key={agent.id} className="flex items-center gap-2" title={agent.desc}>
                    <AgentStatusDot isActive={activeAgentId === agent.id} />
                    <span className="text-[10px] font-mono text-muted-foreground truncate">{agent.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="md:hidden border-b border-border bg-card flex">
              <button onClick={() => setActiveView('dashboard')} className={`flex-1 py-2.5 text-[10px] font-mono uppercase tracking-wider text-center transition-colors ${activeView === 'dashboard' ? 'bg-secondary text-foreground border-b-2 border-primary' : 'text-muted-foreground'}`}>Dashboard</button>
              <button onClick={() => setActiveView('meeting-detail')} className={`flex-1 py-2.5 text-[10px] font-mono uppercase tracking-wider text-center transition-colors ${activeView === 'meeting-detail' ? 'bg-secondary text-foreground border-b-2 border-primary' : 'text-muted-foreground'}`}>Meetings</button>
              <button onClick={() => setActiveView('settings')} className={`flex-1 py-2.5 text-[10px] font-mono uppercase tracking-wider text-center transition-colors ${activeView === 'settings' ? 'bg-secondary text-foreground border-b-2 border-primary' : 'text-muted-foreground'}`}>Settings</button>
            </div>

            <main className="flex-1 overflow-y-auto">
              <div className="p-4 md:p-6 max-w-5xl">
                {activeView === 'dashboard' && renderDashboard()}
                {activeView === 'meeting-detail' && renderMeetingDetail()}
                {activeView === 'settings' && renderSettings()}
              </div>
            </main>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
