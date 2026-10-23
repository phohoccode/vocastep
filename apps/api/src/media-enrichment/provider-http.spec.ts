import { EventEmitter } from 'node:events';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { MediaProviderTransport } from './provider-http';

jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));
jest.mock('node:https', () => ({ request: jest.fn() }));

describe('07K HTTPS boundary without network', () => {
  const dns = lookup as unknown as jest.MockedFunction<
    () => Promise<{ address: string; family: number }[]>
  >;
  const https = request as unknown as jest.MockedFunction<
    (
      options: {
        hostname: string;
        servername: string;
        headers: Record<string, string>;
      },
      callback: (response: IncomingMessage) => void,
    ) => ClientRequest
  >;
  let chunks: Buffer[], headers: Record<string, string>, status: number;
  beforeEach(() => {
    jest.clearAllMocks();
    dns.mockResolvedValue([{ address: '208.80.154.224', family: 4 }]);
    chunks = [Buffer.from('png')];
    headers = { 'content-type': 'image/png' };
    status = 200;
    https.mockImplementation((_options, callback) => {
      const response = Object.assign(new EventEmitter(), {
        headers,
        statusCode: status,
        destroy: jest.fn(),
      });
      const req = Object.assign(new EventEmitter(), {
        end: () =>
          queueMicrotask(() => {
            callback(response as unknown as IncomingMessage);
            for (const chunk of chunks) response.emit('data', chunk);
            response.emit('end');
            req.emit('close');
          }),
        destroy: (error: Error) => {
          req.emit('error', error);
          req.emit('close');
        },
      });
      return req as unknown as ClientRequest;
    });
  });
  const send = () =>
    new MediaProviderTransport().send(
      new URL('https://thumb.wikimedia.org/test.png'),
      { maximum: 10, timeoutMs: 1000 },
    );
  it('pins a public IP with original TLS SNI and Host for the precise thumbnail host', async () => {
    await expect(send()).resolves.toMatchObject({ status: 200 });
    expect(https.mock.calls[0][0]).toMatchObject({
      hostname: '208.80.154.224',
      servername: 'thumb.wikimedia.org',
      headers: { Host: 'thumb.wikimedia.org' },
    });
  });
  it('rejects mixed public/private DNS answers before opening HTTPS', async () => {
    dns.mockResolvedValue([
      { address: '208.80.154.224', family: 4 },
      { address: '169.254.169.254', family: 4 },
    ]);
    await expect(send()).rejects.toHaveProperty('code', 'UNSAFE_PROVIDER_URL');
    expect(https).not.toHaveBeenCalled();
  });
  it('enforces declared Content-Length before consuming a response', async () => {
    headers['content-length'] = '11';
    await expect(send()).rejects.toHaveProperty(
      'code',
      'PROVIDER_SIZE_EXCEEDED',
    );
  });
  it('enforces the byte cap for chunked responses without Content-Length', async () => {
    chunks = [Buffer.alloc(8), Buffer.alloc(8)];
    await expect(send()).rejects.toHaveProperty(
      'code',
      'PROVIDER_SIZE_EXCEEDED',
    );
  });
  it('returns a redirect for explicit rejection and never makes a second destination request', async () => {
    status = 302;
    headers.location = 'http://169.254.169.254/';
    await expect(send()).resolves.toMatchObject({ status: 302 });
    expect(https).toHaveBeenCalledTimes(1);
  });
});
