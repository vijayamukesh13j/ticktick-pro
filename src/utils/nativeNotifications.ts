import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Task } from '../types';

export const CHANNEL_REMINDERS = 'ticktick-reminders';
export const CHANNEL_TIMER = 'ticktick-timer';
export const CHANNEL_STOPWATCH = 'ticktick-stopwatch';
export const CHANNEL_LIVE_CLOCK = 'ticktick-live-clock';

export const ACTION_TYPE_POMO = 'TICKTICK_POMO_LIVE';
export const ACTION_TYPE_STOPWATCH = 'TICKTICK_STOPWATCH_LIVE';

export const POMO_COMPLETE_ID = 900101;
export const POMO_ONGOING_ID = 900102;
export const STOPWATCH_ONGOING_ID = 900201;
export const STOPWATCH_COMPLETE_ID = 900202;

export function formatClockTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const TASK_REMINDER_ID_MIN = 100000;
const TASK_REMINDER_ID_SPAN = 799999;

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function hashReminderNotificationId(taskId: string, reminderLabel: string): number {
  const input = `${taskId}::${reminderLabel}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return TASK_REMINDER_ID_MIN + (Math.abs(hash) % TASK_REMINDER_ID_SPAN);
}

export function parseReminderOffsetMinutes(label: string): number {
  const normalized = label.trim().toLowerCase();
  if (normalized === 'on time' || normalized === 'at time' || normalized === '0m') return 0;
  const minMatch = normalized.match(/(\d+)\s*m/);
  if (minMatch) return Number(minMatch[1]);
  const hourMatch = normalized.match(/(\d+)\s*h/);
  if (hourMatch) return Number(hourMatch[1]) * 60;
  const dayMatch = normalized.match(/(\d+)\s*d/);
  if (dayMatch) return Number(dayMatch[1]) * 1440;
  return 0;
}

/**
 * Computes the exact trigger Date for a task reminder. Returns null if the task has no dueDate
 * or the computed trigger time is already in the past.
 */
export function computeReminderTriggerDate(
  task: Pick<Task, 'dueDate' | 'startTime' | 'status'>,
  reminderLabel: string,
  now: Date = new Date()
): Date | null {
  if (!task.dueDate || task.status === 'completed' || task.status === 'trash' || task.status === 'wont_do') {
    return null;
  }
  const datePart = task.dueDate.slice(0, 10);
  const timePart = task.startTime && /^\d{2}:\d{2}/.test(task.startTime) ? task.startTime.slice(0, 5) : '09:00';
  const baseDate = new Date(`${datePart}T${timePart}:00`);
  if (Number.isNaN(baseDate.getTime())) return null;

  const offsetMinutes = parseReminderOffsetMinutes(reminderLabel);
  const triggerMs = baseDate.getTime() - offsetMinutes * 60_000;
  if (triggerMs <= now.getTime()) return null;
  return new Date(triggerMs);
}

let channelsInitialized = false;

export async function initNativeNotificationChannels(): Promise<void> {
  if (!isNativePlatform() || channelsInitialized) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_REMINDERS,
      name: 'Task Reminders',
      description: 'Exact-time alerts for scheduled tasks and due dates',
      importance: 5,
      visibility: 1,
      vibration: true,
      sound: 'default',
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_TIMER,
      name: 'Pomodoro Focus Timer',
      description: 'Ongoing focus timer status and completion alarms',
      importance: 5,
      visibility: 1,
      vibration: true,
      sound: 'default',
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_STOPWATCH,
      name: 'Stopwatch Focus Tracker',
      description: 'Stopwatch session summaries',
      importance: 3,
      visibility: 1,
      vibration: false,
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_LIVE_CLOCK,
      name: 'Live Running Timer & Stopwatch',
      description: 'Silent live countdown and stopwatch display in the status bar',
      importance: 2,
      visibility: 1,
      vibration: false,
    });
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: ACTION_TYPE_POMO,
          actions: [
            { id: 'pause_pomo', title: 'Pause' },
            { id: 'complete_pomo', title: 'Complete' },
          ],
        },
        {
          id: ACTION_TYPE_STOPWATCH,
          actions: [
            { id: 'pause_stopwatch', title: 'Pause' },
            { id: 'complete_stopwatch', title: 'Save Log' },
          ],
        },
      ],
    });
    channelsInitialized = true;
  } catch (err) {
    console.warn('[NativeNotifications] Failed to create Android channels:', err);
  }
}

export async function checkNativeNotificationPermission(): Promise<NotificationPermission> {
  if (!isNativePlatform()) return 'default';
  try {
    const res = await LocalNotifications.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'default';
  }
}

export async function requestNativeNotificationPermission(): Promise<{
  granted: boolean;
  status: NotificationPermission;
  message: string;
}> {
  if (!isNativePlatform()) {
    return { granted: false, status: 'default', message: 'Not running in native app.' };
  }
  try {
    await initNativeNotificationChannels();
    const res = await LocalNotifications.requestPermissions();
    if (res.display === 'granted') {
      return {
        granted: true,
        status: 'granted',
        message: 'Android notifications enabled for Tasks, Timer & Stopwatch.',
      };
    }
    return {
      granted: false,
      status: 'denied',
      message: 'Please allow notifications for TickTick Pro in Android App Settings.',
    };
  } catch (err) {
    return {
      granted: false,
      status: 'denied',
      message: `Android notification permission error: ${String(err)}`,
    };
  }
}

export async function sendNativeNotificationNow(params: {
  title: string;
  body: string;
  channelId?: string;
  id?: number;
}): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: params.id ?? Math.floor(910000 + (Date.now() % 80000)),
          title: params.title,
          body: params.body,
          channelId: params.channelId || CHANNEL_REMINDERS,
          schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch (err) {
    console.warn('[NativeNotifications] Immediate notification failed:', err);
    return false;
  }
}

export async function scheduleNativePomodoroNotifications(params: {
  targetTimestamp: number;
  taskTitle: string;
  phase: 'work' | 'short_break' | 'long_break';
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    await LocalNotifications.cancel({
      notifications: [{ id: POMO_COMPLETE_ID }, { id: POMO_ONGOING_ID }],
    });

    const endDate = new Date(params.targetTimestamp);
    const finishTimeLabel = endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const phaseLabel =
      params.phase === 'work'
        ? 'Focus Session'
        : params.phase === 'short_break'
          ? 'Short Break'
          : 'Long Break';

    const remainingSecs = Math.max(0, Math.ceil((params.targetTimestamp - Date.now()) / 1000));
    const notifications: LocalNotificationSchema[] = [
      {
        id: POMO_ONGOING_ID,
        title: `⏱️ ${formatClockTime(remainingSecs)} • ${phaseLabel}`,
        body: `${params.taskTitle} • Ends at ${finishTimeLabel}`,
        channelId: CHANNEL_LIVE_CLOCK,
        actionTypeId: ACTION_TYPE_POMO,
        ongoing: true,
        autoCancel: false,
      },
    ];

    if (params.targetTimestamp > Date.now() + 500) {
      notifications.push({
        id: POMO_COMPLETE_ID,
        title: params.phase === 'work' ? '🎉 Focus Session Complete!' : '⚡ Break Finished!',
        body:
          params.phase === 'work'
            ? `Finished "${params.taskTitle}". Great work — time for a break!`
            : `Your break is over. Ready to focus on "${params.taskTitle}"?`,
        channelId: CHANNEL_TIMER,
        schedule: { at: endDate, allowWhileIdle: true },
      });
    }

    await LocalNotifications.schedule({ notifications });
  } catch (err) {
    console.warn('[NativeNotifications] Failed to schedule Pomodoro notifications:', err);
  }
}

export async function cancelNativePomodoroNotifications(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: POMO_COMPLETE_ID }, { id: POMO_ONGOING_ID }],
    });
  } catch {
    // ignore
  }
}

export async function showNativeStopwatchNotification(params: {
  taskTitle: string;
  startedAtMs?: number;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const startedStr = new Date(params.startedAtMs || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    await LocalNotifications.schedule({
      notifications: [
        {
          id: STOPWATCH_ONGOING_ID,
          title: '⏱️ 00:00 • Stopwatch Running',
          body: `${params.taskTitle} • Started at ${startedStr}`,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_STOPWATCH,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch (err) {
    console.warn('[NativeNotifications] Failed to show Stopwatch notification:', err);
  }
}

export async function updateNativePomodoroLiveNotification(params: {
  secondsLeft: number;
  taskTitle: string;
  phase: 'work' | 'short_break' | 'long_break';
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const phaseLabel =
      params.phase === 'work'
        ? 'Focus Timer'
        : params.phase === 'short_break'
          ? 'Short Break'
          : 'Long Break';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: POMO_ONGOING_ID,
          title: `⏱️ ${formatClockTime(params.secondsLeft)} • ${phaseLabel}`,
          body: params.taskTitle,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_POMO,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch {
    // ignore tick update failures
  }
}

export async function updateNativeStopwatchLiveNotification(params: {
  elapsedSeconds: number;
  taskTitle: string;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: STOPWATCH_ONGOING_ID,
          title: `⏱️ ${formatClockTime(params.elapsedSeconds)} • Stopwatch`,
          body: params.taskTitle,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_STOPWATCH,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch {
    // ignore tick update failures
  }
}

export async function registerNativeTimerNotificationActionListener(handlers: {
  onPausePomo: () => void;
  onCompletePomo: () => void;
  onPauseStopwatch: () => void;
  onCompleteStopwatch: () => void;
}): Promise<(() => Promise<void>) | null> {
  if (!isNativePlatform()) return null;
  try {
    const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const actionId = event.actionId;
      if (actionId === 'pause_pomo') handlers.onPausePomo();
      else if (actionId === 'complete_pomo') handlers.onCompletePomo();
      else if (actionId === 'pause_stopwatch') handlers.onPauseStopwatch();
      else if (actionId === 'complete_stopwatch') handlers.onCompleteStopwatch();
    });
    return () => handle.remove();
  } catch {
    return null;
  }
}

export async function clearNativeStopwatchNotification(summary?: {
  taskTitle: string;
  durationMinutes: number;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: STOPWATCH_ONGOING_ID }],
    });
    if (summary && summary.durationMinutes > 0) {
      await sendNativeNotificationNow({
        id: STOPWATCH_COMPLETE_ID,
        title: '✅ Stopwatch Session Logged',
        body: `Logged ${summary.durationMinutes}m on "${summary.taskTitle}".`,
        channelId: CHANNEL_STOPWATCH,
      });
    }
  } catch {
    // ignore
  }
}

/**
 * Syncs all upcoming task reminders to Android's native AlarmManager via Capacitor LocalNotifications.
 * Ensures reminders ring even when the app is completely closed or the phone is locked.
 */
export async function syncAllNativeTaskReminders(tasks: Task[]): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    // Cancel previously scheduled task reminders (leaving timer/stopwatch IDs untouched)
    const pending = await LocalNotifications.getPending();
    const existingTaskIds = (pending.notifications || [])
      .map((n) => n.id)
      .filter((id) => id >= TASK_REMINDER_ID_MIN && id <= TASK_REMINDER_ID_MIN + TASK_REMINDER_ID_SPAN);

    if (existingTaskIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: existingTaskIds.map((id) => ({ id })),
      });
    }

    const now = new Date();
    const upcoming: { id: number; at: Date; title: string; body: string }[] = [];

    for (const task of tasks) {
      if (task.status === 'completed' || task.status === 'trash' || task.status === 'wont_do') {
        continue;
      }
      if (!task.dueDate) continue;

      const reminderLabels =
        task.reminders && task.reminders.length > 0
          ? task.reminders
          : task.startTime
            ? ['On time']
            : [];

      for (const label of reminderLabels) {
        const triggerDate = computeReminderTriggerDate(task, label, now);
        if (!triggerDate) continue;
        upcoming.push({
          id: hashReminderNotificationId(task.id, label),
          at: triggerDate,
          title: `⏰ ${task.title}`,
          body:
            label.toLowerCase() === 'on time'
              ? `Task due now${task.startTime ? ` (${task.startTime})` : ''}`
              : `Reminder (${label}) • Due ${task.dueDate}${task.startTime ? ` at ${task.startTime}` : ''}`,
        });
      }
    }

    // Sort soonest first and cap at 60 to stay safely within Android AlarmManager limits
    upcoming.sort((a, b) => a.at.getTime() - b.at.getTime());
    const toSchedule = upcoming.slice(0, 60);

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({
        notifications: toSchedule.map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          channelId: CHANNEL_REMINDERS,
          schedule: { at: item.at, allowWhileIdle: true },
        })),
      });
    }
  } catch (err) {
    console.warn('[NativeNotifications] Failed to sync task reminders:', err);
  }
}
