-- ============================================================================
-- Migration 015: Fix verify_manager_pin RPC invalid enum 'super_admin' (22P02)
-- Replaces invalid 'super_admin' literal with valid user_role_enum values only
-- ============================================================================

CREATE OR REPLACE FUNCTION public.verify_manager_pin(
    p_store_id UUID,
    p_pin TEXT
)
RETURNS jsonb AS $$
DECLARE
    v_user RECORD;
    v_pin_sha256 TEXT;
BEGIN
    IF p_pin IS NULL OR LENGTH(TRIM(p_pin)) = 0 THEN
        RETURN jsonb_build_object('valid', false, 'error', 'ກະລຸນາປ້ອນລະຫັດ PIN');
    END IF;

    v_pin_sha256 := encode(digest(TRIM(p_pin), 'sha256'), 'hex');

    FOR v_user IN
        SELECT id, full_name_lo, role, pin_hash
        FROM public.users
        WHERE (store_id = p_store_id OR p_store_id IS NULL)
          AND role IN ('owner', 'store_manager')
          AND is_active = TRUE
    LOOP
        IF v_user.pin_hash IS NOT NULL AND
           (v_user.pin_hash = TRIM(p_pin) OR v_user.pin_hash = v_pin_sha256) THEN
            INSERT INTO public.audit_logs (
                id,
                store_id,
                user_id,
                role,
                action_type,
                entity_type,
                entity_id,
                before_data,
                after_data,
                reason,
                created_at
            )
            VALUES (
                uuid_generate_v4(),
                COALESCE(p_store_id, (SELECT id FROM public.stores LIMIT 1)),
                v_user.id,
                v_user.role,
                'MANAGER_PIN_OVERRIDE',
                'AUTH_RPC',
                v_user.id::TEXT,
                '{"authorized": false}'::JSONB,
                jsonb_build_object('authorized', true, 'approver_name', v_user.full_name_lo),
                'Manager PIN verified via RPC Security Definer',
                NOW()
            );

            RETURN jsonb_build_object(
                'valid', true,
                'approver_id', v_user.id,
                'approver_name', v_user.full_name_lo,
                'approver_role', v_user.role
            );
        END IF;
    END LOOP;

    RETURN jsonb_build_object('valid', false, 'error', 'ລະຫັດ PIN ຜູ້ຈັດການບໍ່ຖືກຕ້ອງ');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
