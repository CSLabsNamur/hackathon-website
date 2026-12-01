export default defineEventHandler(async (event) => {
  const {dbUser} = await requirePermission(event, "submissions.read.own");
  await getSubmissionActor(dbUser.id);

  return getAccessibleSubmissionsForParticipant(dbUser.id);
});
