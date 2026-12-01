import { createError } from "h3";
import prisma from "./prisma";
import dayjs from "./dayjs";
import { withEventTransaction } from "./eventEdition";
import { submissionResponseOrder } from "./submissionRequestProgress";
import type { Prisma } from "~~/server/prisma/generated/prisma/client";

export const accessibleSubmissionInclude: Readonly<Prisma.SubmissionInclude> = {
  request: true,
  files: true,
  submittedBy: {
    select: {
      id: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  },
};

export const getSubmissionActor = async (userId: string, db: Prisma.TransactionClient = prisma) => {
  const participant = await db.participant.findUnique({where: {userId}, select: {id: true, teamId: true}});
  if (!participant) {
    throw createError({statusCode: 404, statusMessage: "Participant introuvable"});
  }
  return participant;
};

export function getSubmissionAccessFilter(userId: string) {
  return {
    OR: [
      {request: {teamRequest: false}, participant: {userId}},
      {request: {teamRequest: true}, team: {members: {some: {userId}}}},
    ],
  } satisfies Prisma.SubmissionWhereInput;
}

export const getAccessibleSubmissionsForParticipant = (userId: string) =>
  prisma.submission.findMany({
    where: getSubmissionAccessFilter(userId),
    include: accessibleSubmissionInclude,
    orderBy: [...submissionResponseOrder],
  });

type SubmissionTransactionContext = {
  editionId: string;
  userId: string;
  request: Prisma.SubmissionRequestGetPayload<object>;
  teamId: string | null;
  expectedUpdatedAt?: string | null;
  expectedTeamId?: string | null;
};

type AccessibleSubmission = Prisma.SubmissionGetPayload<{ include: typeof accessibleSubmissionInclude }>;
type SubmissionOwner = { participantId: string } | { teamId: string; submittedById: string };
type SubmissionMutation = (db: Prisma.TransactionClient, existing: AccessibleSubmission | null, owner: SubmissionOwner) => Promise<AccessibleSubmission | null>;

export async function withSubmissionTransaction(context: SubmissionTransactionContext, mutate: SubmissionMutation) {
  return withEventTransaction(context.editionId, async (db) => {
    const request = await db.submissionRequest.findUnique({where: {id: context.request.id}});
    if (!request || request.updatedAt.getTime() !== context.request.updatedAt.getTime()) {
      throw createError({statusCode: 409, statusMessage: "Cette demande a changé. Rechargez-la avant de continuer."});
    }
    if (dayjs().isAfter(dayjs(request.deadline))) {
      throw createError({statusCode: 403, statusMessage: "La date limite de soumission est dépassée."});
    }

    const actor = await getSubmissionActor(context.userId, db);
    let owner: SubmissionOwner = {participantId: actor.id};
    if (request.teamRequest) {
      const {teamId} = actor;
      if (!teamId || teamId !== context.teamId || (context.expectedTeamId !== undefined && teamId !== context.expectedTeamId)) {
        throw createError({statusCode: 409, statusMessage: "Votre équipe a changé. Rechargez la page."});
      }
      owner = {teamId, submittedById: actor.id};
    }

    const requestId = request.id;
    const existing = await db.submission.findUnique({
      where: "teamId" in owner
        ? {requestId_teamId: {requestId, teamId: owner.teamId}}
        : {requestId_participantId: {requestId, participantId: owner.participantId}},
      include: accessibleSubmissionInclude,
    });
    if (context.expectedUpdatedAt !== undefined && (existing?.updatedAt.toISOString() ?? null) !== context.expectedUpdatedAt) {
      throw createError({
        statusCode: 409,
        statusMessage: "Une autre réponse a été enregistrée. Rechargez-la avant de continuer.",
      });
    }

    return mutate(db, existing, owner);
  });
}

export async function queueSubmissionFilesCleanup(db: Prisma.TransactionClient, files: {
  bucket: string;
  path: string
}[]) {
  if (!files.length) return;
  await db.supabaseCleanupJob.createMany({
    data: files.map((file) => ({
      type: "STORAGE_OBJECT",
      bucket: file.bucket,
      target: file.path,
    })),
  });
}
