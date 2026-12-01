import idParamSchema from "#shared/schemas/id";
import * as v from "valibot";

export default defineEventHandler(async (event) => {
  await requirePermission(event, "teams.delete");

  const {id} = await getValidatedRouterParams(event, v.parser(idParamSchema));

  const editionId = await getCurrentEditionId();
  return withEventTransaction(editionId, async (db) => {
    const team = await db.team.findUnique({
      where: {id},
      select: {_count: {select: {members: true}}},
    });

    if (!team) {
      throw createError({statusCode: 404, statusMessage: "Team introuvable."});
    }

    await assertTeamHasNoSubmissions(db, id);
    if (team._count.members > 0) {
      throw createError({statusCode: 400, statusMessage: "Impossible de supprimer une équipe qui a des membres."});
    }

    return db.team.delete({where: {id}});
  });
});
