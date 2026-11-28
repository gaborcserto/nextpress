import { tryCatch, unwrapResult, type Result } from "@nextpress/shared";
import { ApiErrorSchema } from "@nextpress/shared/api-contracts";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly issueCode?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function readErrorBody(body: string, status: number) {
  if (!body) {
    return { message: `Request failed: ${status}` };
  }

  try {
    const parsed: unknown = JSON.parse(body);
    const contract = ApiErrorSchema.safeParse(parsed);

    if (contract.success) {
      return {
        message: contract.data.error,
        issueCode: contract.data.issues?.[0]?.code,
      };
    }

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof parsed.error === "string"
    ) {
      return { message: parsed.error };
    }
  } catch {
    return { message: body };
  }

  return { message: body };
}

export async function apiFetch(
  input: RequestInfo,
  init?: RequestInit,
): Promise<Response> {
  return fetch(input, init);
}

export async function jsonResult<T>(
  input: RequestInfo,
  init?: RequestInit,
): Promise<Result<T>> {
  const [response, fetchError] = await tryCatch<Response>(
    apiFetch(input, init),
  );

  if (fetchError || !response) {
    return [
      null,
      fetchError instanceof Error
        ? fetchError
        : new Error("Network error while fetching"),
    ];
  }

  if (!response.ok) {
    const [text] = await tryCatch<string>(response.text());
    const { message, issueCode } = readErrorBody(text ?? "", response.status);

    return [null, new ApiRequestError(message, response.status, issueCode)];
  }

  return tryCatch<T>(response.json() as Promise<T>);
}

export async function jsonFetcher<T>(
  input: RequestInfo,
  init?: RequestInit,
): Promise<T> {
  return unwrapResult(
    await jsonResult<T>(input, init),
    (error: Error) => error,
  );
}
