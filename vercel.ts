const PRODUCTION_VERCEL_PROJECT_ID = "prj_8AgsAFqhIy1Hvqj9M75kuhHBk2TI";
const STAGING_VERCEL_PROJECT_ID = "prj_yjkCImFRjXluUWVLHTGBXOg49vho";

const projectId = process.env.VERCEL_PROJECT_ID;

const config =
  projectId === PRODUCTION_VERCEL_PROJECT_ID
    ? { crons: [{ path: "/api/cron/notifications", schedule: "0 6 * * *" }] }
    : projectId === STAGING_VERCEL_PROJECT_ID
      ? {}
      : {};

export { config };
