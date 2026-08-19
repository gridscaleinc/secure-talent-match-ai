const { readWechatCases } = require("../src/integrations/wechat-reader");

async function main() {
  const chatNames = process.argv.slice(2);
  const result = await readWechatCases({ chatNames });
  console.log(JSON.stringify({
    status: result.status,
    message: result.message,
    caseCount: result.cases.length,
    logs: result.logs,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
