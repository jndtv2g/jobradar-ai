import { describe, expect, it } from 'vitest';
import { loadProfile } from '../src/lib/profile';
import { scoreDeterministically } from '../src/lib/scoring';
import { findSchedule, shiftAt } from '../src/lib/shift';

const read = (description: string, location = 'Worldwide') => findSchedule({ location, description });

describe('findSchedule', () => {
  it.each<[string, string, string | null]>([
    ['Time Zone : 9:00 AM to 5PM EST', 'NIGHT', 'about 10 PM to 6 AM'],
    ['Working hours: 9am - 6pm PST, Monday to Friday', 'NIGHT', 'about 1 AM to 10 AM'],
    ['Shift is 8 AM–5 PM MST', 'NIGHT', 'about 11 PM to 8 AM'],
    ['Hours: 9 to 5pm CST', 'NIGHT', 'about 11 PM to 7 AM'],
    ['Working Hours: U.S. Business Hours About the Role', 'NIGHT', 'about 10 PM to 6 AM'],
    ['Schedule: Standard US business hours', 'NIGHT', 'about 10 PM to 6 AM'],
    ['Work 9am-5pm CET.', 'MID', 'about 4 PM to 12 AM'],
    ['Must work UK business hours.', 'MID', 'about 5 PM to 1 AM'],
    ['Dayshift (Australian Eastern Daylight Time business hours)', 'MORNING', 'about 7 AM to 3 PM'],
    ['within the Manila, Philippines time zone (4 PM - 12 MN PHT)', 'MID', '4 PM to 12 AM'],
    ['Shift: 10PM - 7AM GMT+8', 'NIGHT', '10 PM to 7 AM'],
    ['Hours: 9 AM to 6 PM (UTC-5)', 'NIGHT', '10 PM to 7 AM'],
    ['Schedule: 2-11pm Singapore time', 'MID', '2 PM to 11 PM'],
    ['Shift: Midshift Setup: WFH', 'MID', null],
    ['Permanent graveyard shift', 'NIGHT', null],
    ['Schedule : Day Shift (Australia-based client) Monday to Friday', 'MORNING', null],
    ['Working hours follow day schedules based on your regional time zone', 'MORNING', null],
    ['Flexible working hours', 'FLEXIBLE', null],
    ['Pick your time-zone, choose your preferred hours', 'FLEXIBLE', null],
    ['Full flexibility : Work when you want, as much as you want', 'FLEXIBLE', null],
    ['Work on your own schedule, anywhere', 'FLEXIBLE', null],
    ['Work independently and asynchronously to meet deadlines', 'FLEXIBLE', null]
  ])('reads "%s"', (text, shift, hours) => {
    expect(read(text)).toMatchObject({ shifts: [shift], hours });
  });
  it.each(['Embed shift-left practices in QA', 'Handle end-of-shift reports', 'Our team works across US time zones', 'For instance, this may mean Central Standard Time (CST) working hours', 'We serve US clients', 'A QA Engineer for our U.S. client in consulting', 'Work schedule: Regular shift', 'Deliver to fixed schedules', 'Support a 24x7 environment, including on-call', 'Generous flexible time off', 'Lead a team in your time zone', 'Candidates in Middle Eastern timezones for this shift', 'Webinar 1 PM to 2 PM EST', 'Flexibility with working hours is essential', 'Work with us and grow', 'We are a central European company'])('ignores "%s"', text => {
    expect(read(text)).toBeNull();
  });
  it.each([
    ['You need a 4 hour overlap with Eastern time zone.', true], ['Reasonable overlap with US business hours', true], ['Overlap 9 AM to 1 PM EST', true],
    ['Full overlap with US business hours', false], ['8 hours overlap with EST working hours', false], ['9 AM to 5 PM EST', false], ['Night shift', false]
  ])('reads "%s" as overlap only: %s', (text, overlapOnly) => {
    expect(read(text)).toMatchObject({ shifts: ['NIGHT'], overlapOnly });
  });
  it('assumes PH time without a zone only when the job is for the Philippines alone', () => {
    expect(read('Shift: Monday-Friday, 11:00 AM-8:00 PM', 'Philippines')).toMatchObject({ shifts: ['MID'], hours: '11 AM to 8 PM' });
    expect(read('Shift: Monday-Friday, 11:00 AM-8:00 PM', 'Philippines and 9 other countries')).toBeNull();
  });
  it('does not guess what PST means on a Philippines job', () => {
    expect(read('Hours: 9 AM to 6 PM PST', 'Philippines')).toBeNull();
    expect(read('Hours: 9 AM to 6 PM PST (US)', 'Philippines')?.shifts).toEqual(['NIGHT']);
  });
  it('keeps every shift a listing offers', () => {
    expect(read('Choose 6am-3pm PHT or 10pm-7am PHT')?.shifts).toEqual(['MORNING', 'NIGHT']);
    expect(read('Rotating shifts')?.shifts).toHaveLength(3);
  });
  it('splits the day by start time', () => {
    expect([4, 10.5, 11, 18.5, 19, 3.5, 25].map(shiftAt)).toEqual(['MORNING', 'MORNING', 'MID', 'MID', 'NIGHT', 'NIGHT', 'NIGHT']);
  });
  it('lowers the score for night shifts only, and always stores a list', () => {
    const score = (description: string) => scoreDeterministically({ source: 't', url: 'https://x.test', title: 'QA Engineer', company: 'X', location: 'Philippines', workplaceType: 'remote', description }, loadProfile());
    expect(score('Night shift').breakdown.schedule).toBe(-5);
    expect(score('Morning shift').breakdown.schedule).toBe(0);
    const good = 'Cypress, API testing and SQL. ';
    for (const night of ['Working hours: 9am - 5pm EST', 'US business hours', 'Graveyard shift']) expect(score(good + night).score).toBeLessThan(50);
    for (const fine of ['4 hours overlap with US business hours', 'Rotating shifts', 'Work 9am-5pm CET', 'Choose 6am-3pm PHT or 10pm-7am PHT', '']) expect(score(good + fine).score).toBeGreaterThanOrEqual(70);
    expect(score('Cypress').shifts).toEqual([]);
  });
});
