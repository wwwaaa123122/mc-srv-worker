/** 可安全回显给客户端的业务错误（带 HTTP 状态码），区别于不应泄露细节的内部异常 */
export class ClientError extends Error {
  constructor(message, status = 400, code) {
    super(message);
    this.name = "ClientError";
    this.status = status;
    this.code = code;
  }
}
