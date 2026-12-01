import * as v from "valibot";
import idParamSchema from "#shared/schemas/id";
import { submissionResponseOrder } from "../../../../utils/submissionRequestProgress";

const authorSelect = {user: {select: {firstName: true, lastName: true}}} as const;

export default defineEventHandler(async (event) => {
  const {ability} = await requireOrganizerAccess(event);
  if (!canUsePermission(ability, "submissionRequests.read") || !canUsePermission(ability, "participants.read")) {
    throw createError({statusCode: 403, statusMessage: "Forbidden"});
  }

  const {id} = await getValidatedRouterParams(event, v.parser(idParamSchema));
  const request = await prisma.submissionRequest.findUnique({
    where: {id},
    select: {
      teamRequest: true,
      type: true,
      submissions: {
        orderBy: [...submissionResponseOrder],
        select: {
          id: true, skipped: true, content: true, updatedAt: true,
          participant: {select: authorSelect},
          submittedBy: {select: authorSelect},
          team: {select: {name: true}},
          files: {select: {id: true, bucket: true, path: true, originalName: true}},
        },
      },
    },
  });
  if (!request) throw createError({statusCode: 404, statusMessage: "Demande de soumission introuvable."});

  return request.submissions.map(({participant, submittedBy, team, ...response}) => ({
    ...response,
    author: (request.teamRequest ? submittedBy : participant)?.user ?? null,
    team: team?.name ?? null,
    hasAnswer: request.type === SubmissionType.TEXT ? Boolean(response.content?.trim()) : response.files.length > 0,
  }));
});
