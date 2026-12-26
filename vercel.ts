const PRODUCTION_VERCEL_PROJECT_ID = "prj_8AgsAFqhIy1Hvqj9M75kuhHBk2TI";

const isProduction =
  process.env.VERCEL_PROJECT_ID === PRODUCTION_VERCEL_PROJECT_ID &&
  process.env.VERCEL_ENV === "production";

export const config = isProduction
  ? {
      crons: [
        {
          path: "/api/cron/notifications",
          schedule: "0 6 * * *",
        },
      ],
    }
  : {};