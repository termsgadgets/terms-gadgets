/**
 * Runs once when a Next.js server starts (dev or production).
 * Adds the default services on the very first start (see lib/default-services.ts).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { seedDefaultServices } = await import("./lib/default-services");
    const created = await seedDefaultServices();
    if (created) console.log(`Added ${created} default service${created === 1 ? "" : "s"}.`);
  } catch (error) {
    // Never stop the server from starting; it tries again on the next start.
    console.error("Couldn't add the default services:", error);
  }
}
