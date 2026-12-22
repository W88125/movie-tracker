// Supabase connection: the same project as the family wishlist (its tables start with wl_, ours with mt_).
// The key is the PUBLIC "publishable" key: it is safe in a website.
// The database only answers people who unlocked the app with the household code, their name and PIN.
// Leave url and key empty, or add ?demo to the address, to run in demo mode (data stays in this browser, code: demo, PIN 1234).
window.MT_CONFIG = {
  supabaseUrl: "https://ekaalesyxdfoqugujvnd.supabase.co",
  supabaseKey: "sb_publishable_Kq36V5ydOxamx7IPDUXfoQ_xIOzMvYl"
};
