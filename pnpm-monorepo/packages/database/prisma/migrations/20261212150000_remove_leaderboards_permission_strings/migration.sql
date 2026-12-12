-- The Leaderboards app is removed, thus the "leaderboards" permission has no
-- function. Remove its permission strings from all roles.
DELETE FROM "PermissionString" WHERE "permissionString" LIKE 'leaderboards;%';
