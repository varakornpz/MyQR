import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('node:fs', () => ({ readFileSync: mocks.read }));
import { BuildStamp } from '../src/components/build-stamp';
afterEach(() => vi.unstubAllEnvs());
describe('image build stamp', () => {
  it('uses the image timestamp in Bangkok time and leaves it unchanged on rerender', () => {
    vi.stubEnv('NODE_ENV', 'production'); mocks.read.mockReturnValue('{"builtAt":"2026-10-28T18:30:00Z"}');
    const html = renderToStaticMarkup(<BuildStamp/>);
    expect(html).toContain('v1.0.1'); expect(html).toContain('29 Oct 2026, 01:30'); expect(html).toContain('(GMT+7)');
    expect(renderToStaticMarkup(<BuildStamp/>)).toBe(html);
  });
  it('does not invent a build date when metadata is missing', () => {
    vi.stubEnv('NODE_ENV', 'production'); mocks.read.mockImplementation(() => { throw new Error('missing'); });
    expect(renderToStaticMarkup(<BuildStamp/>)).toContain('Build date unavailable');
  });
});
