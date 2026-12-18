import type { Lang } from "./types";

/**
 * Converts technical backend / Xray / network error messages into clear,
 * human-friendly messages in Persian (fa) or English (en).
 */
export function friendlyError(raw: string, lang: Lang): string {
  const s = (raw || "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  const fa = lang === "fa";

  // 1. Auth & Password
  if (lower.includes("wrong password")) {
    return fa ? "رمز عبور اشتباه است." : "Incorrect password.";
  }
  if (lower.includes("too many attempts")) {
    return fa
      ? "تعداد تلاش‌های ناموفق زیاد بود. لطفاً یک دقیقه صبر کنید."
      : "Too many failed attempts. Please wait a minute and try again.";
  }
  if (lower.includes("password must be at least 6")) {
    return fa
      ? "رمز عبور باید حداقل ۶ کاراکتر باشد."
      : "Password must be at least 6 characters long.";
  }
  if (lower.includes("unauthorized")) {
    return fa
      ? "نشست شما منقضی شده است. لطفاً دوباره وارد شوید."
      : "Your session has expired. Please sign in again.";
  }

  // 2. Empty group / routing target
  const emptyGroup = s.match(/group "([^"]+)" has no nodes/i);
  if (emptyGroup) {
    const gName = emptyGroup[1];
    return fa
      ? `گروه «${gName}» هیچ سروری ندارد. ابتدا سرور یا اشتراک اضافه کنید و داخل این گروه انتخابش کنید.`
      : `Group "${gName}" has no servers. Add a server or subscription and assign it to this group first.`;
  }

  const unknownTarget = s.match(/unknown target "([^"]+)"/i);
  if (unknownTarget) {
    return fa
      ? `مقصد انتخاب‌شده («${unknownTarget[1]}») وجود ندارد. لطفاً مسیر قانون را دوباره انتخاب کنید.`
      : `Selected target "${unknownTarget[1]}" no longer exists. Please pick another target.`;
  }

  // 3. Subscriptions & Links
  if (
    lower.includes("no valid vmess/vless/trojan/ss") ||
    lower.includes("no supported nodes found")
  ) {
    return fa
      ? "هیچ لینک سرور معتبری پیدا نشد. مطمئن شوید لینک vless، vmess، trojan یا ss درست کپی شده است."
      : "No valid server links found. Make sure your vless, vmess, trojan, or ss link is complete.";
  }
  if (lower.includes("valid http(s) url")) {
    return fa
      ? "آدرس اشتراک معتبر نیست؛ باید با http:// یا https:// شروع شود."
      : "Please enter a valid subscription URL starting with http:// or https://.";
  }
  if (lower.includes("unknown subscription")) {
    return fa ? "این اشتراک پیدا نشد." : "Subscription not found.";
  }
  if (lower.includes("unsupported protocol")) {
    return fa
      ? "پروتکل این لینک پشتیبانی نمی‌شود."
      : "This link uses an unsupported protocol.";
  }

  // 4. Rules & Settings validation
  if (lower.includes("enter at least one domain")) {
    return fa
      ? "لطفاً حداقل یک سایت، آی‌پی یا پورت وارد کنید."
      : "Please enter at least one domain, IP, or port.";
  }
  if (lower.includes("invalid port")) {
    return fa
      ? "شماره پورت نامعتبر است (باید بین ۱ تا ۶۵۵۳۵ باشد)."
      : "Invalid port number (must be between 1 and 65535).";
  }
  if (lower.includes("file name must look like") || lower === "bad name") {
    return fa
      ? "نام فایل باید با پسوند .dat باشد (مثلاً geosite.dat)."
      : "File name must end with .dat (for example, geosite.dat).";
  }
  if (lower.includes("upload failed or file empty") || lower.includes("file too small")) {
    return fa
      ? "فایل دریافتی یا آپلودشده ناقص یا خالی است. دوباره تلاش کنید."
      : "The uploaded or downloaded file is empty or incomplete. Please try again.";
  }

  // 5. Xray config / missing .dat files
  if (lower.includes("config rejected by xray")) {
    if (
      lower.includes(".dat") ||
      lower.includes("no such file") ||
      lower.includes("failed to load") ||
      lower.includes("not found in")
    ) {
      return fa
        ? "فایل لیست سایت‌ها (geo / dlc.dat) پیدا نشد. به بخش «تنظیمات ← به‌روزرسانی لیست‌های geo» بروید و لیست‌ها را دانلود کنید."
        : "A geo/rule data file (.dat) is missing. Go to Settings → Update geo lists to download it.";
    }
    return fa
      ? "تنظیمات توسط Xray پذیرفته نشد. یکی از قوانین یا لینک سرورها نامعتبر است (جزئیات در بخش لاگ‌ها)."
      : "Xray rejected the configuration. One of your rules or server links may be invalid (check Logs).";
  }

  // 6. Firewall (nftables) & Core lifecycle
  if (lower.startsWith("nft:") || lower.includes("nft:")) {
    return fa
      ? "خطا در تنظیم فایروال روتر (nftables). این گزینه فقط روی روتر OpenWrt با دسترسی root و نام صحیح اینترفیس LAN کار می‌کند."
      : "Router firewall (nftables) setup failed. Transparent proxy requires OpenWrt with root access and a valid LAN interface.";
  }
  if (lower.includes("xray exited")) {
    return fa
      ? "اتصال به‌طور غیرمنتظره قطع شد. لطفاً بخش «لاگ‌ها» را بررسی کنید."
      : "Xray stopped unexpectedly. Please check Logs for details.";
  }

  // 7. Network / HTTP / Timeout errors
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return fa
      ? "ارتباط با پنل برقرار نشد. اتصال شبکه یا روشن بودن سرویس پنجه را بررسی کنید."
      : "Could not reach the Panje panel. Check your network connection.";
  }
  if (lower.includes("deadline exceeded") || lower.includes("timeout")) {
    return fa
      ? "پاسخی دریافت نشد (زمان انتظار تمام شد). اینترنت یا آدرس واردشده را بررسی کنید."
      : "Request timed out. Check your internet connection or the URL.";
  }
  if (lower.includes("no such host")) {
    return fa
      ? "آدرس واردشده پیدا نشد (خطای DNS). اتصال اینترنت یا صحت آدرس را بررسی کنید."
      : "Host not found (DNS error). Check the address or your internet connection.";
  }
  if (lower.includes("connection refused")) {
    return fa
      ? "اتصال به سرور رد شد. ممکن است سرور خاموش یا آدرس اشتباه باشد."
      : "Connection refused by the server.";
  }
  if (lower.includes("404 not found")) {
    return fa
      ? "آدرس یا فایل مورد نظر پیدا نشد (خطای ۴۰۴)."
      : "The requested URL or file was not found (404).";
  }
  if (lower.includes("403 forbidden")) {
    return fa
      ? "دسترسی به این آدرس مسدود یا غیرمجاز است (خطای ۴۰۳)."
      : "Access to this URL was denied (403).";
  }
  if (lower.includes("bad request")) {
    return fa
      ? "اطلاعات ارسال‌شده نامعتبر است. لطفاً مقادیر را بررسی کنید."
      : "Invalid request. Please check the entered values.";
  }

  return s;
}
