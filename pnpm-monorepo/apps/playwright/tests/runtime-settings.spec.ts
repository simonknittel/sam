import { expect, test } from "../fixtures/test";

/**
 * The build of the app has no settings (see setup/global-setup.ts), and each
 * worker starts it with its own address
 */
test("the app uses the address of its start, not of its build", async ({
  baseURL,
  page,
  request,
}) => {
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(await manifestResponse.json()).toMatchObject({
    start_url: `${baseURL}/app`,
  });

  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(`^${baseURL}/`),
  );
});
