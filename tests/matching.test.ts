import { describe, expect, it } from 'vitest';
import { scoreJob } from '../src/lib/matching';

describe('scoreJob fallback', () => {
  it('rewards QA automation, matching skills and remote roles', async () => {
    delete process.env.OPENAI_API_KEY;
    const result = await scoreJob({ source: 'test', url: 'https://example.com/job', title: 'Senior QA Automation Engineer', company: 'Example', location: 'Remote - Philippines', description: 'Playwright, Cypress, Katalon, API testing, SQL and remote work.' });
    expect(result.score).toBeGreaterThan(50);
    expect(result.skillsFound).toContain('Playwright');
  });
});
