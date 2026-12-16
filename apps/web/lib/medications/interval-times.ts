const minutesPerDay = 24 * 60;

export type IntervalPreviewTime = { time: string; nextDay: boolean };

export function previewIntervalTimes(
  start: string,
  hours: number,
): IntervalPreviewTime[] {
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(start);
  if (!clock || !Number.isSafeInteger(hours) || hours <= 0) return [];

  const startMinute = Number(clock[1]) * 60 + Number(clock[2]);
  const times = [];
  for (let elapsed = 0; elapsed < minutesPerDay; elapsed += hours * 60) {
    const minute = startMinute + elapsed;
    const withinDay = minute % minutesPerDay;
    const hourText = String(Math.floor(withinDay / 60)).padStart(2, "0");
    const minuteText = String(withinDay % 60).padStart(2, "0");
    times.push({
      time: `${hourText}:${minuteText}`,
      nextDay: minute >= minutesPerDay,
    });
  }
  return times;
}
