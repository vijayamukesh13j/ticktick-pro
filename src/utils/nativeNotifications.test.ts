import { describe, expect, it } from 'vitest';
import {
  computeReminderTriggerDate,
  hashReminderNotificationId,
  parseReminderOffsetMinutes,
} from './nativeNotifications';

describe('nativeNotifications helpers', () => {
  it('parses reminder offset labels into minutes', () => {
    expect(parseReminderOffsetMinutes('On time')).toBe(0);
    expect(parseReminderOffsetMinutes('5m before')).toBe(5);
    expect(parseReminderOffsetMinutes('30m before')).toBe(30);
    expect(parseReminderOffsetMinutes('1h before')).toBe(60);
    expect(parseReminderOffsetMinutes('1d before')).toBe(1440);
  });

  it('computes future reminder trigger dates and ignores past or completed tasks', () => {
    const now = new Date('2026-12-08T10:00:00');

    const futureTrigger = computeReminderTriggerDate(
      { dueDate: '2026-12-08', startTime: '11:00', status: 'todo' },
      '15m before',
      now
    );
    expect(futureTrigger).not.toBeNull();
    expect(futureTrigger?.getHours()).toBe(10);
    expect(futureTrigger?.getMinutes()).toBe(45);

    const pastTrigger = computeReminderTriggerDate(
      { dueDate: '2026-12-08', startTime: '09:00', status: 'todo' },
      'On time',
      now
    );
    expect(pastTrigger).toBeNull();

    const completedTrigger = computeReminderTriggerDate(
      { dueDate: '2026-12-09', startTime: '11:00', status: 'completed' },
      'On time',
      now
    );
    expect(completedTrigger).toBeNull();
  });

  it('produces deterministic notification IDs within the task reminder range', () => {
    const id1 = hashReminderNotificationId('task-1', '5m before');
    const id2 = hashReminderNotificationId('task-1', '5m before');
    const id3 = hashReminderNotificationId('task-2', '5m before');

    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(id1).toBeGreaterThanOrEqual(100000);
    expect(id1).toBeLessThan(900000);
  });
});
