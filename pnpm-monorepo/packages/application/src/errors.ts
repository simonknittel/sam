import { NotFoundError, ValidationError } from "@sam-monorepo/api-contract";
import { isPrismaError, PrismaErrorCode } from "@sam-monorepo/database/client";

export {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type ValidationErrorOptions,
} from "@sam-monorepo/api-contract";

/** P2025 also comes when a record that the write connects is gone */
export const rethrowRecordNotFound = async <Result>(
  write: () => Promise<Result>,
  message: string,
): Promise<Result> => {
  try {
    return await write();
  } catch (error) {
    if (isPrismaError(error, PrismaErrorCode.RecordNotFound))
      throw new NotFoundError(message, { cause: error });

    throw error;
  }
};

export const rethrowUniqueConstraintFailed = async <Result>(
  write: () => Promise<Result>,
  message: string,
): Promise<Result> => {
  try {
    return await write();
  } catch (error) {
    if (isPrismaError(error, PrismaErrorCode.UniqueConstraintFailed))
      throw new ValidationError(message, { cause: error });

    throw error;
  }
};
