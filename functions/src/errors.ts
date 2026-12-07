export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = () => new AppError(404, 'not_found', 'Anmodningen findes ikke.');
export const unauthenticated = () => new AppError(401, 'unauthenticated', 'Log ind igen med MitID.');
export const badRequest = (msg: string, code = 'invalid') => new AppError(400, code, msg);
export const conflict = (msg: string, code = 'invalid_state') => new AppError(409, code, msg);
export const tooMany = (msg: string, code = 'rate_limited') => new AppError(429, code, msg);
export const forbidden = (msg = 'Adgang nægtet.') => new AppError(403, 'forbidden', msg);
