import { observe, paymentHash } from "./observe.ts";
try {
  const sender = process.env.FIBER_SENDER_RPC,
    receiver = process.env.FIBER_RECEIVER_RPC;
  if (!sender || !receiver)
    throw Error(
      "Set FIBER_SENDER_RPC and FIBER_RECEIVER_RPC to the respective local nodes.",
    );
  console.log(
    JSON.stringify(
      await observe(paymentHash(process.argv[2]), sender, receiver),
      null,
      2,
    ),
  );
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
