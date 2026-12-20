-- Only the owner manages a dashboard of the Game MFD, thus the "gameMfd"
-- permission has no function. Remove its permission strings from all roles.
DELETE FROM "PermissionString" WHERE "permissionString" LIKE 'gameMfd;%';
