import { getSubmissionRequestProgress, submissionResponseOrder } from "../../../utils/submissionRequestProgress";

export default defineEventHandler(async (event) => {
  const {ability} = await requireOrganizerAccess(event);
  if (!canUsePermission(ability, "submissionRequests.read")) {
    throw createError({statusCode: 403, statusMessage: "Forbidden"});
  }
  const canReadResponses = canUsePermission(ability, "participants.read");

  return prisma.$transaction(async (db) => {
    const settings = await getCurrentEdition({editionId: true, startDate: true, endDate: true}, db);
    const requests = await db.submissionRequest.findMany({
      orderBy: [{deadline: "asc"}, {id: "asc"}],
      include: {_count: {select: {submissions: true}}},
    });
    if (!canReadResponses) {
      return {settings, requests: requests.map((request) => ({...request, progress: null}))};
    }

    const [totalParticipants, totalTeams] = await Promise.all([
      db.participant.count(),
      db.team.count({where: {OR: [{members: {some: {}}}, {submissions: {some: {}}}]}}),
    ]);

    const responses = await db.submission.findMany({
      orderBy: [...submissionResponseOrder],
      select: {
        requestId: true, participantId: true, teamId: true, skipped: true, content: true,
        _count: {select: {files: true}},
      },
    });
    const responsesByRequest = Map.groupBy(responses, ({requestId}) => requestId);

    return {
      settings,
      requests: requests.map((request) => {
        const records = (responsesByRequest.get(request.id) ?? []).map((response) => ({
          participantId: response.participantId,
          teamId: response.teamId,
          skipped: response.skipped,
          hasAnswer: request.type === SubmissionType.TEXT ? Boolean(response.content?.trim()) : response._count.files > 0,
        }));
        return {
          ...request,
          progress: {
            ...getSubmissionRequestProgress(request.teamRequest, records),
            total: request.teamRequest ? totalTeams : totalParticipants,
          },
        };
      }),
    };
  }, {isolationLevel: "RepeatableRead"});
});
