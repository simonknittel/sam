import {
  captureAsyncFunc as _captureAsyncFunc,
  setContextMissingStrategy,
} from "aws-xray-sdk-core";

setContextMissingStrategy(
  process.env.ENVIRONMENT === "local"
    ? /** Locally, no X-Ray daemon runs: ignore the missing context */
      () => {}
    : "LOG_ERROR",
);

export const captureAsyncFunc = <Result>(
  name: string,
  callback: () => Promise<Result>,
): Promise<Result> =>
  _captureAsyncFunc(name, async (subsegment) => {
    try {
      const result = await callback();

      subsegment?.close();
      subsegment?.flush();

      return result;
    } catch (error) {
      subsegment?.close(error instanceof Error ? error : String(error));
      subsegment?.flush();

      throw error;
    }
  });
