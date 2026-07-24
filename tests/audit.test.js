const { auditUrl, AuditError } = require('../lib/audit');

function mockHtmlResponse({ status = 200, html, contentType = 'text/html; charset=utf-8' }) {
  return {
    status,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    text: async () => html,
  };
}

describe('auditUrl', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('happy path: parses title, meta, h1s, image alt gaps, and word count', async () => {
    const html = `
      <html>
        <head>
          <title>  Acme Widgets — Home  </title>
          <meta name="description" content="We make the finest widgets in town.">
        </head>
        <body>
          <h1>Welcome to Acme</h1>
          <img src="a.jpg" alt="A widget">
          <img src="b.jpg">
          <img src="c.jpg" alt="">
          <p>Widgets are great and everyone should own at least one.</p>
        </body>
      </html>`;

    global.fetch = jest.fn().mockResolvedValue(mockHtmlResponse({ html }));

    const report = await auditUrl('https://example.com/');

    expect(report.httpStatus).toBe(200);
    expect(report.title).toBe('Acme Widgets — Home');
    expect(report.metaDescription).toBe('We make the finest widgets in town.');
    expect(report.h1Count).toBe(1);
    expect(report.totalImages).toBe(3);
    expect(report.imagesMissingAlt).toBe(2); // one missing attr, one empty alt=""
    expect(report.wordCount).toBeGreaterThan(0);
    expect(typeof report.responseTimeMs).toBe('number');
  });

  test('failure case: invalid URL is rejected before any network call', async () => {
    global.fetch = jest.fn();

    await expect(auditUrl('not-a-url')).rejects.toThrow(AuditError);
    await expect(auditUrl('not-a-url')).rejects.toMatchObject({ code: 'INVALID_URL', status: 400 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('failure case: non-HTML response is rejected with NOT_HTML', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      mockHtmlResponse({ html: '{"ok":true}', contentType: 'application/json' })
    );

    await expect(auditUrl('https://api.example.com/data.json')).rejects.toMatchObject({
      code: 'NOT_HTML',
      status: 422,
    });
  });

  test('failure case: network failure is wrapped as FETCH_FAILED, never throws raw', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    await expect(auditUrl('https://this-domain-does-not-resolve.invalid')).rejects.toMatchObject({
      code: 'FETCH_FAILED',
      status: 502,
    });
  });
});
