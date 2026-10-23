import { mapCommons, WikimediaProvider } from './wikimedia.provider';
import {
  FakeMediaProvider,
  commonsPage,
} from '../../test/support/fake-media-provider';
import type { ProviderResponse } from './provider-http';

describe('07K Commons normalization regression', () => {
  it.each(['image/png', 'image/jpeg', 'image/webp'])(
    'keeps supported raster type %s and real thumbnail metadata',
    (mime) => {
      const page = commonsPage();
      page.imageinfo[0].mime = mime;
      expect(mapCommons(page)?.rightsStatus).toBe('REVIEW_REQUIRED');
    },
  );
  it.each(['2.0', '2.5', '3.0', '4.0'])(
    'preserves existing BY and BY-SA allowlist version %s',
    (version) => {
      for (const [family, label] of [
        ['by', 'CC BY'],
        ['by-sa', 'CC BY-SA'],
      ])
        expect(
          mapCommons(
            commonsPage(
              333,
              `${label} ${version}`,
              `https://creativecommons.org/licenses/${family}/${version}`,
            ),
          )?.rightsStatus,
        ).toBe('REVIEW_REQUIRED');
    },
  );
  it.each([
    ['Unknown', ''],
    ['CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/'],
    ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/'],
    ['CC BY 4.0', 'https://creativecommons.org.evil.example/licenses/by/4.0/'],
    ['CC BY 4.0', 'https://user@creativecommons.org/licenses/by/4.0/'],
    ['CC BY 4.0', 'https://creativecommons.org:8443/licenses/by/4.0/'],
    ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/?approved=true'],
    ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/#approved'],
    ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/us/'],
  ])(
    'never grants unsupported/restricted/hostile license metadata %s %s',
    (label, url) => {
      expect(mapCommons(commonsPage(333, label, url))?.rightsStatus).toBe(
        'BLOCKED',
      );
    },
  );
  it.each([
    'javascript:alert(1)',
    'http://thumb.wikimedia.org/x.png',
    'https://127.0.0.1/x.png',
    'https://169.254.169.254/x.png',
    'https://thumb.wikimedia.org.evil.example/x.png',
    'https://user@thumb.wikimedia.org/x.png',
    'https://thumb.wikimedia.org:8443/x.png',
    'https://thumb.wikimedia.org/x.png#fragment',
  ])('does not expose an unsafe thumbnail URL %s', (url) => {
    const page = commonsPage();
    page.imageinfo[0].thumburl = url;
    const result = mapCommons(page);
    expect(result).toMatchObject({
      thumbnailUrl: null,
      previewUrl: page.imageinfo[0].url,
      previewStatus: 'ORIGINAL',
      previewReasons: ['UNSAFE_THUMBNAIL_URL'],
    });
  });
  it('blocks missing original import while still offering a real safe thumbnail', () => {
    const page = commonsPage();
    page.imageinfo[0].url = '';
    expect(mapCommons(page)).toMatchObject({
      rightsStatus: 'BLOCKED',
      previewStatus: 'THUMBNAIL',
    });
    expect(mapCommons(page)?.restrictions).toContain('UNSUPPORTED_IMAGE');
  });
  it('does not infer raw SVG/HTML thumbnail type from a PNG original', () => {
    const page = commonsPage();
    page.imageinfo[0].thumburl = 'https://thumb.wikimedia.org/raw.svg';
    expect(mapCommons(page)).toMatchObject({
      thumbnailUrl: null,
      previewStatus: 'ORIGINAL',
      previewReasons: ['UNSUPPORTED_THUMBNAIL_TYPE'],
    });
  });
  it('blocks a missing creator and does not emit metadata as HTML', () => {
    const page = commonsPage();
    page.imageinfo[0].extmetadata.Artist.value = '';
    expect(mapCommons(page)).toMatchObject({
      creator: '',
      rightsStatus: 'BLOCKED',
    });
    expect(mapCommons(page)?.restrictions).toContain('CREATOR_MISSING');
    page.imageinfo[0].extmetadata.Artist.value =
      '<a href="javascript:alert(1)">Test author</a>';
    expect(mapCommons(page)?.creator).toBe('Test author');
  });
  it('uses no hostile description URL and does not fabricate a URL from title text', () => {
    const page = commonsPage();
    expect(
      mapCommons({
        ...page,
        imageinfo: [
          {
            ...page.imageinfo[0],
            descriptionurl: 'https://evil.example/source',
          },
        ],
      })?.sourcePageUrl,
    ).toBe('https://commons.wikimedia.org/w/index.php?curid=333');
    expect(mapCommons({ ...page, pageid: -1 })).toBeNull();
    expect(mapCommons({ ...page, title: 'Not a file' })).toBeNull();
  });
  it('requests thumb MIME, bounded imageinfo and server search paging without title URL synthesis', async () => {
    const transport = new FakeMediaProvider();
    const send = jest.spyOn(transport, 'send');
    await new WikimediaProvider(transport).search(
      'accommodation lodging',
      2,
      1000,
    );
    const [url, options] = send.mock.calls[0];
    expect(url.searchParams.get('iiprop')).toContain('thumbmime');
    expect(url.searchParams.get('iiurlwidth')).toBe('320');
    expect(url.searchParams.get('gsroffset')).toBe('5');
    expect(options.maximum).toBe(262144);
  });
  it.each([404, 429, 302, 503])(
    'surfaces provider HTTP %s without following redirects or fabricating results',
    async (status) => {
      const transport = new FakeMediaProvider();
      jest.spyOn(transport, 'send').mockResolvedValue({
        status,
        headers: { 'content-type': 'application/json' },
        body: Buffer.from('{}'),
      });
      await expect(
        new WikimediaProvider(transport).search('accommodation', 1, 1000),
      ).rejects.toHaveProperty(
        'code',
        status === 404
          ? 'PROVIDER_NOT_FOUND'
          : status === 429
            ? 'PROVIDER_RATE_LIMIT'
            : 'PROVIDER_UNAVAILABLE',
      );
    },
  );
  it('preserves provider timeout and malformed JSON failures', async () => {
    const transport = new FakeMediaProvider();
    const timeout = Object.assign(new Error('test timeout'), {
      code: 'PROVIDER_TIMEOUT',
    });
    const send = jest.spyOn(transport, 'send').mockRejectedValueOnce(timeout);
    await expect(
      new WikimediaProvider(transport).search('test', 1, 1000),
    ).rejects.toHaveProperty('code', 'PROVIDER_TIMEOUT');
    send.mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'text/html' },
      body: Buffer.from('<html>not metadata</html>'),
    });
    await expect(
      new WikimediaProvider(transport).search('test', 1, 1000),
    ).rejects.toHaveProperty('code', 'PROVIDER_MALFORMED');
  });
  it('does not accept a redirect or wrong MIME when downloading the original', async () => {
    const transport = new FakeMediaProvider();
    const candidate = mapCommons(commonsPage())!;
    const send = jest.spyOn(transport, 'send');
    for (const response of [
      {
        status: 302,
        headers: { 'content-type': 'image/png' },
        body: Buffer.alloc(0),
      },
      {
        status: 200,
        headers: { 'content-type': 'text/html' },
        body: Buffer.from('<script>test</script>'),
      },
    ] satisfies ProviderResponse[]) {
      send.mockResolvedValue(response);
      await expect(
        new WikimediaProvider(transport).download(candidate, 1024, 1000),
      ).rejects.toHaveProperty('code');
    }
  });
  it('preserves real Commons thumbnail host independently of blocked import rights', () => {
    const page = commonsPage(
      333,
      'CC BY-NC 4.0',
      'https://creativecommons.org/licenses/by-nc/4.0/',
    );
    page.imageinfo[0].thumburl =
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Offline.png/330px-Offline.png?utm_source=commons.wikimedia.org';
    const result = mapCommons(page);
    expect(result).toMatchObject({
      thumbnailUrl: page.imageinfo[0].thumburl,
      previewUrl: page.imageinfo[0].thumburl,
      previewStatus: 'THUMBNAIL',
      rightsStatus: 'BLOCKED',
    });
  });
  it.each([
    [
      'CC BY-SA 3.0',
      'https://creativecommons.org/licenses/by-sa/3.0',
      'https://creativecommons.org/licenses/by-sa/3.0/',
    ],
    [
      'CC BY 4.0',
      'http://creativecommons.org/licenses/by/4.0/deed.en',
      'https://creativecommons.org/licenses/by/4.0/',
    ],
    [
      'CC0',
      'http://creativecommons.org/publicdomain/zero/1.0/deed.en',
      'https://creativecommons.org/publicdomain/zero/1.0/',
    ],
    [
      'Public domain',
      'https://creativecommons.org/publicdomain/mark/1.0',
      'https://creativecommons.org/publicdomain/mark/1.0/',
    ],
  ])(
    'canonicalizes an already supported license identity %s',
    (label, url, canonical) => {
      expect(mapCommons(commonsPage(333, label, url))).toMatchObject({
        licenseUrl: canonical,
        rightsStatus: 'REVIEW_REQUIRED',
        verificationStatus: 'PROVIDER_METADATA_UNVERIFIED',
      });
    },
  );
  it('blocks a license version mismatch as well as a family mismatch', () => {
    expect(
      mapCommons(
        commonsPage(
          333,
          'CC BY 4.0',
          'https://creativecommons.org/licenses/by/3.0/',
        ),
      ),
    ).toMatchObject({
      rightsStatus: 'BLOCKED',
    });
    expect(
      mapCommons(
        commonsPage(
          333,
          'CC BY 4.0',
          'https://creativecommons.org/licenses/by/3.0/',
        ),
      )?.restrictions,
    ).toContain('LICENSE_METADATA_MISMATCH');
  });
  it('previews an SVG via the provider raster thumbnail while retaining unsupported original import', () => {
    const page = commonsPage();
    page.title = 'File:Offline.svg';
    page.imageinfo[0].mime = 'image/svg+xml';
    page.imageinfo[0].url =
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/Offline.svg';
    page.imageinfo[0].thumburl =
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Offline.svg/330px-Offline.svg.png';
    expect(mapCommons(page)).toMatchObject({
      previewStatus: 'THUMBNAIL',
      previewMime: 'image/png',
      previewUrl: page.imageinfo[0].thumburl,
      rightsStatus: 'BLOCKED',
    });
    expect(mapCommons(page)?.restrictions).toContain('UNSUPPORTED_IMAGE');
  });
  it('uses the provider description page and falls back only to documented numeric page ID', () => {
    const page = commonsPage();
    const described = {
      ...page,
      imageinfo: [
        {
          ...page.imageinfo[0],
          descriptionurl:
            'https://commons.wikimedia.org/wiki/File:Offline_river_bank.png',
        },
      ],
    };
    expect(mapCommons(described)?.sourcePageUrl).toBe(
      described.imageinfo[0].descriptionurl,
    );
    expect(mapCommons(page)?.sourcePageUrl).toBe(
      'https://commons.wikimedia.org/w/index.php?curid=333',
    );
  });
  it('uses a safe original raster fallback only when upstream lacks a usable thumbnail', () => {
    const page = commonsPage();
    page.imageinfo[0].thumburl = '';
    expect(mapCommons(page)).toMatchObject({
      thumbnailUrl: null,
      previewUrl: page.imageinfo[0].url,
      previewStatus: 'ORIGINAL',
      previewReasons: ['THUMBNAIL_MISSING'],
    });
  });
  it('reports unavailable SVG preview without inventing a raster URL', () => {
    const page = commonsPage();
    page.imageinfo[0].mime = 'image/svg+xml';
    page.imageinfo[0].thumburl = '';
    expect(mapCommons(page)).toMatchObject({
      previewUrl: null,
      previewStatus: 'UNAVAILABLE',
      previewReasons: ['THUMBNAIL_MISSING', 'ORIGINAL_PREVIEW_UNSUPPORTED'],
    });
  });
});
