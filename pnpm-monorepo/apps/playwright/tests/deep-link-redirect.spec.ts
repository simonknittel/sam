import { createCitizen } from "../fixtures/factories";
import { expect, test } from "../fixtures/test";

test("a visitor opens a deep link, signs in, and the login page sends them to the deep link", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "deep-link" });

  await page.goto("/app/account/sessions");

  await expect(page).toHaveURL("/?redirect-to=%2Fapp%2Faccount%2Fsessions");
  await expect(page.getByRole("button", { name: "Login" })).toBeVisible();

  await signIn(citizen.user);
  await page.reload();

  await expect(page).toHaveURL("/app/account/sessions");
});

test("a deep link visit with a stale session cookie lands on the login page with the target preserved", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "stale-cookie" });
  await signIn(citizen.user);
  // For example after a sign-out on a different device
  await prisma.session.deleteMany({ where: { userId: citizen.user.id } });

  await page.goto("/app/ai-agents?x=1");

  await expect(page).toHaveURL("/?redirect-to=%2Fapp%2Fai-agents%3Fx%3D1");
  await expect(page.getByRole("button", { name: "Login" })).toBeVisible();
});

/**
 * One vector proves that the login page validates the target. The unit test of
 * `validateRedirectTo()` has the other vectors.
 */
test("the login page refuses a redirect target on a different host and sends the user to the dashboard", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "open-redirect" });
  await signIn(citizen.user);

  await page.goto(
    `/?redirect-to=${encodeURIComponent("//evil.example.com/app")}`,
  );

  await expect(page).toHaveURL("/app/dashboard");
});
