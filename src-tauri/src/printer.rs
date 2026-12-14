use serde::Serialize;
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsPrinterInfo {
    pub name: String,
    pub is_default: bool,
}

/// Sends raw ESC/POS bytes to a thermal printer over TCP/IP (Raw Socket 9100).
pub fn send_via_lan(ip: &str, port: u16, data: &[u8]) -> Result<(), String> {
    let addr_str = format!("{}:{}", ip.trim(), port);
    let addr: SocketAddr = addr_str
        .parse()
        .map_err(|e| format!("Invalid printer IP/Port '{}': {}", addr_str, e))?;

    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(3))
        .map_err(|e| format!("Cannot connect to printer at {}: {}", addr_str, e))?;

    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
    stream
        .write_all(data)
        .map_err(|e| format!("Failed sending data to {}: {}", addr_str, e))?;
    stream
        .flush()
        .map_err(|e| format!("Failed flushing data to {}: {}", addr_str, e))?;

    Ok(())
}

#[cfg(target_os = "windows")]
mod win32_spooler {
    use super::WindowsPrinterInfo;
    use std::ffi::c_void;
    use std::ptr;
    use std::time::{Duration, Instant};

    const PRINTER_ENUM_LOCAL: u32 = 0x0000_0002;
    const PRINTER_ENUM_CONNECTIONS: u32 = 0x0000_0004;

    // Printer status & attribute flags (winspool.h)
    const PRINTER_STATUS_PAUSED: u32 = 0x0000_0001;
    const PRINTER_STATUS_ERROR: u32 = 0x0000_0002;
    const PRINTER_STATUS_PAPER_JAM: u32 = 0x0000_0008;
    const PRINTER_STATUS_PAPER_OUT: u32 = 0x0000_0010;
    const PRINTER_STATUS_OFFLINE: u32 = 0x0000_0080;
    const PRINTER_STATUS_NOT_AVAILABLE: u32 = 0x0000_1000;
    const PRINTER_STATUS_USER_INTERVENTION: u32 = 0x0010_0000;
    const PRINTER_STATUS_OUT_OF_MEMORY: u32 = 0x0020_0000;
    const PRINTER_STATUS_DOOR_OPEN: u32 = 0x0040_0000;
    const PRINTER_ATTRIBUTE_WORK_OFFLINE: u32 = 0x0000_0400;

    // Print job status & control flags (winspool.h)
    const JOB_STATUS_PAUSED: u32 = 0x0000_0001;
    const JOB_STATUS_ERROR: u32 = 0x0000_0002;
    const JOB_STATUS_DELETING: u32 = 0x0000_0004;
    const JOB_STATUS_OFFLINE: u32 = 0x0000_0020;
    const JOB_STATUS_PAPEROUT: u32 = 0x0000_0040;
    const JOB_STATUS_PRINTED: u32 = 0x0000_0080;
    const JOB_STATUS_DELETED: u32 = 0x0000_0100;
    const JOB_STATUS_BLOCKED_DEVQ: u32 = 0x0000_0200;
    const JOB_STATUS_USER_INTERVENTION: u32 = 0x0000_0400;
    const JOB_STATUS_RESTART: u32 = 0x0000_0800;
    const JOB_STATUS_COMPLETE: u32 = 0x0000_1000;

    const JOB_FAULT_MASK: u32 = JOB_STATUS_ERROR
        | JOB_STATUS_PAPEROUT
        | JOB_STATUS_OFFLINE
        | JOB_STATUS_USER_INTERVENTION
        | JOB_STATUS_BLOCKED_DEVQ
        | JOB_STATUS_RESTART
        | JOB_STATUS_PAUSED;

    const JOB_DONE_MASK: u32 = JOB_STATUS_PRINTED | JOB_STATUS_COMPLETE | JOB_STATUS_DELETED;

    const JOB_CONTROL_CANCEL: u32 = 3;
    const JOB_CONTROL_DELETE: u32 = 5;

    const POS_DOC_PREFIX: &str = "QuickOne POS";
    const STALE_JOB_AGE_SECS: u64 = 18;
    const RECEIPT_WATCHDOG_TIMEOUT_MS: u64 = 15_000;
    const DRAWER_WATCHDOG_TIMEOUT_MS: u64 = 4_000;
    const WATCHDOG_POLL_INTERVAL_MS: u64 = 500;

    #[derive(Copy, Clone, PartialEq, Eq)]
    pub enum PurgeMode {
        /// Delete only faulted jobs or POS jobs stuck >= 10 seconds before printing a new bill.
        PrePrint,
        /// Delete all leftover QuickOne POS jobs and faulted jobs when POS app starts.
        Startup,
        /// Delete all jobs on the target printer when user explicitly clicks Clear Queue.
        All,
    }

    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct SystemTime {
        w_year: u16,
        w_month: u16,
        w_day_of_week: u16,
        w_day: u16,
        w_hour: u16,
        w_minute: u16,
        w_second: u16,
        w_milliseconds: u16,
    }

    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct FileTime {
        dw_low_date_time: u32,
        dw_high_date_time: u32,
    }

    #[repr(C)]
    struct DocInfo1W {
        p_doc_name: *const u16,
        p_output_file: *const u16,
        p_datatype: *const u16,
    }

    #[repr(C)]
    struct PrinterInfo4W {
        p_printer_name: *mut u16,
        p_server_name: *mut u16,
        attributes: u32,
    }

    #[repr(C)]
    struct PrinterInfo2W {
        p_server_name: *mut u16,
        p_printer_name: *mut u16,
        p_share_name: *mut u16,
        p_port_name: *mut u16,
        p_driver_name: *mut u16,
        p_comment: *mut u16,
        p_location: *mut u16,
        p_dev_mode: *mut c_void,
        p_sep_file: *mut u16,
        p_print_processor: *mut u16,
        p_datatype: *mut u16,
        p_parameters: *mut u16,
        p_security_descriptor: *mut c_void,
        attributes: u32,
        priority: u32,
        default_priority: u32,
        start_time: u32,
        until_time: u32,
        status: u32,
        c_jobs: u32,
        average_ppm: u32,
    }

    #[repr(C)]
    struct JobInfo1W {
        job_id: u32,
        p_printer_name: *mut u16,
        p_machine_name: *mut u16,
        p_user_name: *mut u16,
        p_document: *mut u16,
        p_datatype: *mut u16,
        p_status: *mut u16,
        status: u32,
        priority: u32,
        position: u32,
        total_pages: u32,
        pages_printed: u32,
        submitted: SystemTime,
    }

    #[link(name = "winspool")]
    unsafe extern "system" {
        fn OpenPrinterW(
            p_printer_name: *const u16,
            ph_printer: *mut *mut c_void,
            p_default: *const c_void,
        ) -> i32;
        fn ClosePrinter(h_printer: *mut c_void) -> i32;
        fn StartDocPrinterW(
            h_printer: *mut c_void,
            level: u32,
            p_doc_info: *const DocInfo1W,
        ) -> u32;
        fn EndDocPrinter(h_printer: *mut c_void) -> i32;
        fn StartPagePrinter(h_printer: *mut c_void) -> i32;
        fn EndPagePrinter(h_printer: *mut c_void) -> i32;
        fn WritePrinter(
            h_printer: *mut c_void,
            p_buf: *const u8,
            cb_buf: u32,
            pc_written: *mut u32,
        ) -> i32;
        fn GetDefaultPrinterW(psz_buffer: *mut u16, pcch_buffer: *mut u32) -> i32;
        fn EnumPrintersW(
            flags: u32,
            name: *const u16,
            level: u32,
            p_printer_enum: *mut u8,
            cb_buf: u32,
            pcb_needed: *mut u32,
            pc_returned: *mut u32,
        ) -> i32;
        fn GetPrinterW(
            h_printer: *mut c_void,
            level: u32,
            p_printer: *mut u8,
            cb_buf: u32,
            pcb_needed: *mut u32,
        ) -> i32;
        fn EnumJobsW(
            h_printer: *mut c_void,
            first_job: u32,
            no_jobs: u32,
            level: u32,
            p_job: *mut u8,
            cb_buf: u32,
            pcb_needed: *mut u32,
            pc_returned: *mut u32,
        ) -> i32;
        fn GetJobW(
            h_printer: *mut c_void,
            job_id: u32,
            level: u32,
            p_job: *mut u8,
            cb_buf: u32,
            pcb_needed: *mut u32,
        ) -> i32;
        fn SetJobW(
            h_printer: *mut c_void,
            job_id: u32,
            level: u32,
            p_job: *mut u8,
            command: u32,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemTimeAsFileTime(lp_system_time_as_file_time: *mut FileTime);
        fn SystemTimeToFileTime(
            lp_system_time: *const SystemTime,
            lp_file_time: *mut FileTime,
        ) -> i32;
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn wide_ptr_to_string(ptr_u16: *const u16) -> String {
        if ptr_u16.is_null() {
            return String::new();
        }
        let mut len = 0usize;
        while unsafe { *ptr_u16.add(len) } != 0 {
            len += 1;
        }
        let slice = unsafe { std::slice::from_raw_parts(ptr_u16, len) };
        String::from_utf16_lossy(slice)
    }

    fn filetime_to_u64(ft: FileTime) -> u64 {
        ((ft.dw_high_date_time as u64) << 32) | (ft.dw_low_date_time as u64)
    }

    fn job_age_seconds(submitted: &SystemTime) -> Option<u64> {
        if submitted.w_year == 0 {
            return None;
        }
        let mut job_ft = FileTime::default();
        let ok = unsafe { SystemTimeToFileTime(submitted as *const SystemTime, &mut job_ft) };
        if ok == 0 {
            return None;
        }
        let mut now_ft = FileTime::default();
        unsafe { GetSystemTimeAsFileTime(&mut now_ft) };

        let now_ticks = filetime_to_u64(now_ft);
        let job_ticks = filetime_to_u64(job_ft);
        Some(now_ticks.saturating_sub(job_ticks) / 10_000_000)
    }

    pub fn get_default_printer_name() -> Option<String> {
        let mut needed: u32 = 0;
        unsafe {
            GetDefaultPrinterW(ptr::null_mut(), &mut needed);
        }
        if needed == 0 {
            return None;
        }
        let mut buf: Vec<u16> = vec![0; needed as usize];
        let ok = unsafe { GetDefaultPrinterW(buf.as_mut_ptr(), &mut needed) };
        if ok == 0 {
            return None;
        }
        let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let name = String::from_utf16_lossy(&buf[..len]);
        if name.trim().is_empty() {
            None
        } else {
            Some(name)
        }
    }

    fn resolve_target_printer(printer_name: Option<&str>) -> Result<String, String> {
        match printer_name {
            Some(name) if !name.trim().is_empty() => Ok(name.trim().to_string()),
            _ => get_default_printer_name().ok_or_else(|| {
                "No printer selected and no default Windows printer found".to_string()
            }),
        }
    }

    fn cancel_and_delete_job(h_printer: *mut c_void, job_id: u32) -> bool {
        let cancel_ok =
            unsafe { SetJobW(h_printer, job_id, 0, ptr::null_mut(), JOB_CONTROL_CANCEL) };
        let delete_ok =
            unsafe { SetJobW(h_printer, job_id, 0, ptr::null_mut(), JOB_CONTROL_DELETE) };
        cancel_ok != 0 || delete_ok != 0
    }

    fn alloc_aligned_buffer(byte_len: u32) -> Vec<u64> {
        vec![0u64; (byte_len as usize).div_ceil(8)]
    }

    fn has_blocking_job(h_printer: *mut c_void) -> bool {
        let mut needed: u32 = 0;
        let mut returned: u32 = 0;
        unsafe {
            EnumJobsW(h_printer, 0, 64, 1, ptr::null_mut(), 0, &mut needed, &mut returned);
        }
        if needed == 0 {
            return false;
        }
        let mut buffer = alloc_aligned_buffer(needed);
        let ok = unsafe {
            EnumJobsW(
                h_printer,
                0,
                64,
                1,
                buffer.as_mut_ptr() as *mut u8,
                needed,
                &mut needed,
                &mut returned,
            )
        };
        if ok == 0 || returned == 0 {
            return false;
        }
        let jobs = unsafe {
            std::slice::from_raw_parts(buffer.as_ptr() as *const JobInfo1W, returned as usize)
        };
        jobs.iter().any(|job| {
            let is_fault_or_deleting = (job.status & (JOB_FAULT_MASK | JOB_STATUS_DELETING)) != 0;
            let is_stale_pos = unsafe { wide_ptr_to_string(job.p_document) }
                .starts_with(POS_DOC_PREFIX)
                && job_age_seconds(&job.submitted)
                    .map(|age| age >= STALE_JOB_AGE_SECS)
                    .unwrap_or(false);
            is_fault_or_deleting || is_stale_pos
        })
    }

    fn purge_jobs_on_handle(h_printer: *mut c_void, mode: PurgeMode) -> u32 {
        let mut needed: u32 = 0;
        let mut returned: u32 = 0;
        unsafe {
            EnumJobsW(
                h_printer,
                0,
                256,
                1,
                ptr::null_mut(),
                0,
                &mut needed,
                &mut returned,
            );
        }
        if needed == 0 {
            return 0;
        }

        let mut buffer = alloc_aligned_buffer(needed);
        let ok = unsafe {
            EnumJobsW(
                h_printer,
                0,
                256,
                1,
                buffer.as_mut_ptr() as *mut u8,
                needed,
                &mut needed,
                &mut returned,
            )
        };
        if ok == 0 || returned == 0 {
            return 0;
        }

        let jobs = unsafe {
            std::slice::from_raw_parts(buffer.as_ptr() as *const JobInfo1W, returned as usize)
        };

        let mut deleted_count: u32 = 0;
        for job in jobs {
            let doc_name = unsafe { wide_ptr_to_string(job.p_document) };
            let is_pos_job = doc_name.starts_with(POS_DOC_PREFIX);
            let is_faulted = (job.status & JOB_FAULT_MASK) != 0;
            let is_stale_pos = is_pos_job
                && job_age_seconds(&job.submitted)
                    .map(|age| age >= STALE_JOB_AGE_SECS)
                    .unwrap_or(true);

            let should_delete = match mode {
                PurgeMode::All => true,
                PurgeMode::Startup => is_pos_job,
                PurgeMode::PrePrint => is_faulted || is_stale_pos,
            };

            if should_delete && cancel_and_delete_job(h_printer, job.job_id) {
                deleted_count += 1;
            }
        }

        deleted_count
    }

    fn check_printer_ready(h_printer: *mut c_void, target_name: &str) -> Result<(), String> {
        let mut needed: u32 = 0;
        unsafe {
            GetPrinterW(h_printer, 2, ptr::null_mut(), 0, &mut needed);
        }
        if needed == 0 {
            return Ok(());
        }

        let mut buffer = alloc_aligned_buffer(needed);
        let ok = unsafe {
            GetPrinterW(
                h_printer,
                2,
                buffer.as_mut_ptr() as *mut u8,
                needed,
                &mut needed,
            )
        };
        if ok == 0 || ((needed as usize) < std::mem::size_of::<PrinterInfo2W>()) {
            return Ok(());
        }

        let info = unsafe { &*(buffer.as_ptr() as *const PrinterInfo2W) };
        let status = info.status;
        let attrs = info.attributes;

        if (status & PRINTER_STATUS_PAPER_OUT) != 0 {
            return Err(format!(
                "ເຄື່ອງພິມ '{}' ໝົດເຈ້ຍ (Paper Out) — ຂ້າມການພິມບິນນີ້ເພື່ອບໍ່ໃຫ້ຄິວຄ້າງ",
                target_name
            ));
        }
        if (status & PRINTER_STATUS_DOOR_OPEN) != 0 {
            return Err(format!(
                "ຝາເຄື່ອງພິມ '{}' ເປີດຢູ່ (Cover Open) — ຂ້າມການພິມບິນນີ້",
                target_name
            ));
        }
        if (status & PRINTER_STATUS_PAPER_JAM) != 0 {
            return Err(format!(
                "ເຄື່ອງພິມ '{}' ຕິດເຈ້ຍ (Paper Jam) — ຂ້າມການພິມບິນນີ້",
                target_name
            ));
        }
        if (status & PRINTER_STATUS_PAUSED) != 0 {
            return Err(format!(
                "ເຄື່ອງພິມ '{}' ຖືກຢຸດຊົ່ວຄາວ (Paused) — ຂ້າມການພິມບິນນີ້",
                target_name
            ));
        }
        if (status & (PRINTER_STATUS_OFFLINE | PRINTER_STATUS_NOT_AVAILABLE)) != 0
            || (attrs & PRINTER_ATTRIBUTE_WORK_OFFLINE) != 0
        {
            return Err(format!(
                "ເຄື່ອງພິມ '{}' ປິດໄຟ / ຫຼຸດສາຍ USB (Offline) — ຂ້າມການພິມບິນນີ້",
                target_name
            ));
        }
        if (status
            & (PRINTER_STATUS_ERROR
                | PRINTER_STATUS_USER_INTERVENTION
                | PRINTER_STATUS_OUT_OF_MEMORY))
            != 0
        {
            return Err(format!(
                "ເຄື່ອງພິມ '{}' ມີຂໍ້ຜິດພາດ (Printer Error) — ຂ້າມການພິມບິນນີ້",
                target_name
            ));
        }

        Ok(())
    }

    /// Background watchdog for cheap USB thermal printers that accept spooling silently even when
    /// out of paper or powered off. Auto-deletes the job if it faults or stays stuck past timeout.
    fn spawn_job_watchdog(printer_name: String, job_id: u32, timeout_ms: u64) {
        std::thread::spawn(move || {
            let wide_printer = to_wide_null(&printer_name);
            let mut h_printer: *mut c_void = ptr::null_mut();
            let opened =
                unsafe { OpenPrinterW(wide_printer.as_ptr(), &mut h_printer, ptr::null()) };
            if opened == 0 || h_printer.is_null() {
                return;
            }

            let started = Instant::now();
            let timeout = Duration::from_millis(timeout_ms);
            let poll_step = Duration::from_millis(WATCHDOG_POLL_INTERVAL_MS);

            loop {
                std::thread::sleep(poll_step);

                let mut needed: u32 = 0;
                unsafe {
                    GetJobW(h_printer, job_id, 1, ptr::null_mut(), 0, &mut needed);
                }
                if needed == 0 {
                    // Job completed and already removed from Windows Print Spooler
                    break;
                }

                let mut buf = alloc_aligned_buffer(needed);
                let ok = unsafe {
                    GetJobW(
                        h_printer,
                        job_id,
                        1,
                        buf.as_mut_ptr() as *mut u8,
                        needed,
                        &mut needed,
                    )
                };
                if ok == 0 || (needed as usize) < std::mem::size_of::<JobInfo1W>() {
                    break;
                }

                let job = unsafe { &*(buf.as_ptr() as *const JobInfo1W) };
                if (job.status & JOB_DONE_MASK) != 0 {
                    break;
                }

                if (job.status & JOB_FAULT_MASK) != 0 || started.elapsed() >= timeout {
                    let _ = cancel_and_delete_job(h_printer, job_id);
                    break;
                }
            }

            unsafe {
                ClosePrinter(h_printer);
            }
        });
    }

    pub fn list_printers() -> Result<Vec<WindowsPrinterInfo>, String> {
        let default_name = get_default_printer_name().unwrap_or_default();
        let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
        let mut needed: u32 = 0;
        let mut returned: u32 = 0;

        unsafe {
            EnumPrintersW(
                flags,
                ptr::null(),
                4,
                ptr::null_mut(),
                0,
                &mut needed,
                &mut returned,
            );
        }

        if needed == 0 {
            return Ok(Vec::new());
        }

        let mut buffer = alloc_aligned_buffer(needed);
        let ok = unsafe {
            EnumPrintersW(
                flags,
                ptr::null(),
                4,
                buffer.as_mut_ptr() as *mut u8,
                needed,
                &mut needed,
                &mut returned,
            )
        };

        if ok == 0 {
            return Err("Failed to enumerate Windows printers".to_string());
        }

        let infos = unsafe {
            std::slice::from_raw_parts(
                buffer.as_ptr() as *const PrinterInfo4W,
                returned as usize,
            )
        };

        let mut result = Vec::with_capacity(infos.len());
        for info in infos {
            let name = unsafe { wide_ptr_to_string(info.p_printer_name) };
            if !name.is_empty() {
                let is_default = !default_name.is_empty()
                    && name.eq_ignore_ascii_case(&default_name);
                result.push(WindowsPrinterInfo { name, is_default });
            }
        }

        // Put default printer first
        result.sort_by(|a, b| b.is_default.cmp(&a.is_default).then(a.name.cmp(&b.name)));
        Ok(result)
    }

    pub fn purge_printer_queue(printer_name: Option<&str>, mode: PurgeMode) -> Result<u32, String> {
        let target_name = resolve_target_printer(printer_name)?;
        let wide_printer = to_wide_null(&target_name);
        let mut h_printer: *mut c_void = ptr::null_mut();

        let opened = unsafe { OpenPrinterW(wide_printer.as_ptr(), &mut h_printer, ptr::null()) };
        if opened == 0 || h_printer.is_null() {
            return Err(format!(
                "Cannot open Windows printer '{}' to clear queue.",
                target_name
            ));
        }

        let deleted = purge_jobs_on_handle(h_printer, mode);
        unsafe { ClosePrinter(h_printer) };
        Ok(deleted)
    }

    pub fn send_raw_to_printer(
        printer_name: Option<&str>,
        data: &[u8],
        job_kind: Option<&str>,
    ) -> Result<(), String> {
        let target_name = resolve_target_printer(printer_name)?;
        let is_drawer = matches!(job_kind, Some("drawer"));
        let doc_label = if is_drawer {
            "QuickOne POS Drawer"
        } else {
            "QuickOne POS Receipt"
        };

        let wide_printer = to_wide_null(&target_name);
        let wide_doc = to_wide_null(doc_label);
        let wide_raw = to_wide_null("RAW");

        let mut h_printer: *mut c_void = ptr::null_mut();
        let opened = unsafe { OpenPrinterW(wide_printer.as_ptr(), &mut h_printer, ptr::null()) };
        if opened == 0 || h_printer.is_null() {
            return Err(format!(
                "Cannot open Windows printer '{}'. Check printer name and USB connection.",
                target_name
            ));
        }

        // 1. Clear any previously stuck/faulted POS jobs before evaluating readiness & printing
        let _ = purge_jobs_on_handle(h_printer, PurgeMode::PrePrint);

        // 1b. If a cancelled/faulted job is STILL blocking the USB port (e.g. printer still has no paper),
        // wait briefly (up to 250ms) in case paper was just loaded; if still blocked, skip queueing!
        if has_blocking_job(h_printer) {
            std::thread::sleep(Duration::from_millis(125));
            let _ = purge_jobs_on_handle(h_printer, PurgeMode::PrePrint);
            if has_blocking_job(h_printer) {
                std::thread::sleep(Duration::from_millis(125));
                if has_blocking_job(h_printer) {
                    unsafe { ClosePrinter(h_printer) };
                    return Err(format!(
                        "ເຄື່ອງພິມ '{}' ຍັງຄ້າງຄິວ / ໝົດເຈ້ຍ — ຂ້າມການພິມບິນນີ້ເພື່ອບໍ່ໃຫ້ບິນສະສົມ",
                        target_name
                    ));
                }
            }
        }

        // 2. Skip spooling immediately if Windows already reports paper-out / cover-open / offline
        if let Err(reason) = check_printer_ready(h_printer, &target_name) {
            unsafe { ClosePrinter(h_printer) };
            return Err(reason);
        }

        let doc_info = DocInfo1W {
            p_doc_name: wide_doc.as_ptr(),
            p_output_file: ptr::null(),
            p_datatype: wide_raw.as_ptr(),
        };

        let job_id = unsafe { StartDocPrinterW(h_printer, 1, &doc_info) };
        if job_id == 0 {
            unsafe { ClosePrinter(h_printer) };
            return Err(format!("StartDocPrinterW failed for '{}'", target_name));
        }

        let page_ok = unsafe { StartPagePrinter(h_printer) };
        if page_ok == 0 {
            let _ = cancel_and_delete_job(h_printer, job_id);
            unsafe {
                EndDocPrinter(h_printer);
                ClosePrinter(h_printer);
            }
            return Err(format!("StartPagePrinter failed for '{}'", target_name));
        }

        let mut written: u32 = 0;
        let write_ok = unsafe {
            WritePrinter(
                h_printer,
                data.as_ptr(),
                data.len() as u32,
                &mut written,
            )
        };

        if write_ok == 0 || (written as usize) < data.len() {
            let _ = cancel_and_delete_job(h_printer, job_id);
            unsafe {
                EndPagePrinter(h_printer);
                EndDocPrinter(h_printer);
                ClosePrinter(h_printer);
            }
            return Err(format!(
                "WritePrinter incomplete for '{}' ({}/{} bytes)",
                target_name,
                written,
                data.len()
            ));
        }

        unsafe {
            EndPagePrinter(h_printer);
            EndDocPrinter(h_printer);
            ClosePrinter(h_printer);
        }

        // 3. Guard against cheap USB printers that silently stall when out of paper or powered off
        let timeout_ms = if is_drawer {
            DRAWER_WATCHDOG_TIMEOUT_MS
        } else {
            RECEIPT_WATCHDOG_TIMEOUT_MS
        };
        spawn_job_watchdog(target_name, job_id, timeout_ms);

        Ok(())
    }
}

#[cfg(target_os = "windows")]
pub fn send_via_windows_spooler(
    printer_name: Option<&str>,
    data: &[u8],
    job_kind: Option<&str>,
) -> Result<(), String> {
    win32_spooler::send_raw_to_printer(printer_name, data, job_kind)
}

#[cfg(not(target_os = "windows"))]
pub fn send_via_windows_spooler(
    _printer_name: Option<&str>,
    _data: &[u8],
    _job_kind: Option<&str>,
) -> Result<(), String> {
    Err("Windows spooler printing is only supported on Windows".to_string())
}

#[cfg(target_os = "windows")]
pub fn purge_windows_print_queue(printer_name: Option<&str>, purge_all: bool) -> Result<u32, String> {
    let mode = if purge_all {
        win32_spooler::PurgeMode::All
    } else {
        win32_spooler::PurgeMode::Startup
    };
    win32_spooler::purge_printer_queue(printer_name, mode)
}

#[cfg(not(target_os = "windows"))]
pub fn purge_windows_print_queue(
    _printer_name: Option<&str>,
    _purge_all: bool,
) -> Result<u32, String> {
    Ok(0)
}

#[cfg(target_os = "windows")]
pub fn list_installed_printers() -> Result<Vec<WindowsPrinterInfo>, String> {
    win32_spooler::list_printers()
}

#[cfg(not(target_os = "windows"))]
pub fn list_installed_printers() -> Result<Vec<WindowsPrinterInfo>, String> {
    Ok(Vec::new())
}
