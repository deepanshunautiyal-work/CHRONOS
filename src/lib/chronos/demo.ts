import type { FileInput } from "./engine";

/**
 * Fictional demonstration datasets. These are raw file contents: they are fed
 * through the same import, normalization and correlation code as uploads.
 * Names, hosts and addresses are invented; IPs use documentation ranges.
 */
const DEVICE_LOG = `record_id,timestamp,event_type,device_id,user,ip_address,description,session_ref
DEV-001,2026-03-14T08:02:11Z,device_boot,WS-FIN-07,m.okafor,10.20.4.17,Workstation powered on (FICTIONAL DEMO DATA),
DEV-002,2026-03-14T13:34:40+05:30,user_logon,WS-FIN-07,m.okafor,10.20.4.17,Interactive logon at console (FICTIONAL DEMO DATA),S-4471
DEV-003,1773476100,process_start,WS-FIN-07,m.okafor,10.20.4.17,"Archive utility started, command line recorded (FICTIONAL DEMO DATA)",S-4471
DEV-004,14 Mar 2026 08:21:30 UTC,usb_connected,WS-FIN-07,m.okafor,10.20.4.17,"Removable volume ""KESTREL-16G"" mounted (FICTIONAL DEMO DATA)",S-4471
DEV-005,2026-03-14 08:23:05,file_copy,WS-FIN-07,m.okafor,10.20.4.17,214 files copied to removable volume (FICTIONAL DEMO DATA),S-4471
DEV-006,03/04/2026 09:10:00 +00:00,software_install,WS-FIN-07,m.okafor,10.20.4.17,Remote-access tool installed (FICTIONAL DEMO DATA),
DEV-007,,usb_disconnected,WS-FIN-07,m.okafor,10.20.4.17,Removable volume ejected (FICTIONAL DEMO DATA),S-4471
DEV-008,2026-03-14T08:41:12.250Z,log_cleared,WS-FIN-07,m.okafor,10.20.4.17,Security event log cleared (FICTIONAL DEMO DATA),S-4471
DEV-008,2026-03-14T08:41:12.250Z,log_cleared,WS-FIN-07,m.okafor,10.20.4.17,Security event log cleared (FICTIONAL DEMO DATA),S-4471
`;

const AUTH_LOG = JSON.stringify(
  [
    {
      id: "AUTH-101",
      time: "2026-03-14T08:03:55Z",
      event: "login_failed",
      account: "m.okafor",
      host: "WS-FIN-07",
      source_ip: "10.20.4.17",
      message: "Password rejected (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-102",
      time: "2026-03-14T08:04:38.120Z",
      event: "login_success",
      account: "m.okafor",
      host: "WS-FIN-07",
      source_ip: "10.20.4.17",
      session: "S-4471",
      message: "Password accepted (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-103",
      time: 1773475800000,
      event: "mfa_challenge_passed",
      account: "m.okafor",
      host: "WS-FIN-07",
      source_ip: "10.20.4.17",
      session: "S-4471",
      message: "Second factor accepted for finance share (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-104",
      time: "Sat, 14 Mar 2026 03:19:02 -0500",
      event: "vpn_login_success",
      account: "svc-backup",
      host: "VPN-GW-01",
      source_ip: "203.0.113.45",
      message: "Remote access session opened (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-105",
      time: "2026-03-14T09:20:10+01:00",
      event: "privilege_escalation",
      account: "svc-backup",
      host: "FS-CORE-02",
      source_ip: "203.0.113.45",
      message: "Account added to local administrators (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-106",
      time: "yesterday evening",
      event: "password_reset",
      account: "j.tanaka",
      host: "HR-LT-03",
      source_ip: "10.20.7.52",
      message: "Help desk reset, time noted by hand (FICTIONAL DEMO DATA)",
    },
    {
      id: "AUTH-107",
      time: "2026-03-14T08:44:00Z",
      event: "logout",
      account: "m.okafor",
      host: "WS-FIN-07",
      source_ip: "10.20.4.17",
      session: "S-4471",
      message: "Session closed (FICTIONAL DEMO DATA)",
    },
  ],
  null,
  2,
);

const NETWORK_LOG = `log_id,datetime,action,hostname,src_ip,dst_ip,bytes,details
NET-201,2026-03-14 08:05:02Z,dns_query,WS-FIN-07,10.20.4.17,10.20.0.2,96,Lookup for files.example.net (FICTIONAL DEMO DATA)
NET-202,2026-03-14T08:19:05Z,inbound_connection,VPN-GW-01,203.0.113.45,10.20.0.10,4120,Tunnel established (FICTIONAL DEMO DATA)
NET-203,2026-03-14T16:20:44+08:00,smb_session,FS-CORE-02,203.0.113.45,10.20.1.22,88213,Share enumeration (FICTIONAL DEMO DATA)
NET-204,1773477000,large_outbound_transfer,WS-FIN-07,10.20.4.17,198.51.100.23,48211930,46 MB sent to external host (FICTIONAL DEMO DATA)
NET-205,3/14/2026 8:26:10 AM UTC,outbound_connection,WS-FIN-07,10.20.4.17,198.51.100.23,2210,TLS session opened (FICTIONAL DEMO DATA)
NET-206,2026-03-14T08:42:00Z,connection_blocked,FW-EDGE-01,10.20.9.80,198.51.100.99,0,Egress rule denied connection (FICTIONAL DEMO DATA)
NET-207,2026-03-14T09:31:07Z,dns_query,KIOSK-LOBBY-01,10.20.11.3,10.20.0.2,84,Lookup for time.example.org (FICTIONAL DEMO DATA)
`;

export const DEMO_FILES: FileInput[] = [
  { name: "demo_device_activity.csv", text: DEVICE_LOG, size: DEVICE_LOG.length },
  { name: "demo_authentication_log.json", text: AUTH_LOG, size: AUTH_LOG.length },
  { name: "demo_network_activity.csv", text: NETWORK_LOG, size: NETWORK_LOG.length },
];

export const DEMO_INVESTIGATION = {
  title: "DEMO · Operation Glasshouse (fictional)",
  description:
    "Fictional demonstration case. Three invented logs (device, authentication, network) covering a suspected data transfer from a finance workstation. No real people, systems or events.",
  referenceId: "DEMO-2026-001",
};
