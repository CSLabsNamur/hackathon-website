export default defineEventHandler(async (event) => {
  const {dbUser} = await requirePermission(event, "participants.read.own");

  const participant = await prisma.participant.findUnique({
    where: {userId: dbUser.id},
    include: {
      team: {
        include: {
          room: {select: {name: true}},
          submissions: {
            where: {request: {teamRequest: true}},
            select: {requestId: true},
          },
          members: {
            select: {
              id: true,
              githubAccount: true,
              linkedInAccount: true,
              school: true,
              caution: true,
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                },
              },
              submissions: {
                where: {request: {teamRequest: false}},
                select: {requestId: true},
              },
            },
          },
        },
      },
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });

  if (!participant) {
    throw createError({statusCode: 404, statusMessage: "Participant introuvable"});
  }

  const accessibleSubmissions = await getAccessibleSubmissionsForParticipant(dbUser.id);

  return {
    ...participant,
    submissions: accessibleSubmissions,
    authorization: {
      roleKeys: getGrantedRoleKeys(dbUser),
      permissionKeys: getGrantedPermissionKeys(dbUser),
    },
  };
});
