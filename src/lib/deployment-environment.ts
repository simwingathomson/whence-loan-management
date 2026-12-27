// Identify only the WHENCE Staging Vercel deployment.
const STAGING_PROJECT_ID = "prj_yjkCImFRjXluUWVLHTGBXOg49vho";

export function isStagingDeployment(): boolean {
  return (
    process.env.VERCEL_PROJECT_ID === STAGING_PROJECT_ID &&
    process.env.VERCEL_ENV === "preview"
  );
}