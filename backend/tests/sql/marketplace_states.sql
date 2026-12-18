-- Additional state and withdrawal checks after the primary suite.
SET SESSION AUTHORIZATION cgai_profile_login;
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000001',false);
SELECT public.assert_true(marketplace.approve('00000000-0000-4000-8000-000000000011',1,true,10), 'reapprove after opt-out');
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION cgai_buyer_login;
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000002',false);
SELECT marketplace.place_order('00000000-0000-4000-8000-000000000014',1,1200,'LKR',2,'00000000-0000-4000-8000-000000000021') ->> 'reference' AS failed_ref \gset
SELECT marketplace.place_order('00000000-0000-4000-8000-000000000014',1,1200,'LKR',2,'00000000-0000-4000-8000-000000000022') ->> 'reference' AS cancelled_ref \gset
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION cgai_payment_login;
SELECT public.assert_true(marketplace.notify(:'failed_ref',2400,'LKR','failed','fixture002'), 'failed payment accepted');
SELECT public.assert_true(marketplace.notify(:'cancelled_ref',2400,'LKR','cancelled','fixture003'), 'cancelled payment accepted');
SELECT public.assert_true(NOT marketplace.notify(:'failed_ref',2400,'LKR','verified','fixture002'), 'terminal failed cannot become verified');
SELECT public.assert_true(NOT marketplace.notify(:'cancelled_ref',2400,'LKR','verified','fixture003'), 'terminal cancelled cannot become verified');
RESET SESSION AUTHORIZATION;
SELECT public.assert_true((SELECT remaining FROM marketplace.offers) = 10, 'failed and cancelled release reserved quantity once');
UPDATE public.products SET revision = 2 WHERE id = '00000000-0000-4000-8000-000000000011';
SELECT public.assert_true((SELECT count(*) FROM marketplace.public_offers) = 0, 'product revision invalidates approval');
SET SESSION AUTHORIZATION cgai_profile_login;
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000001',false);
SELECT public.assert_true(marketplace.approve('00000000-0000-4000-8000-000000000011',2,true,10), 'approve current revision');
RESET SESSION AUTHORIZATION;
DELETE FROM gallery.current_editions;
SELECT public.assert_true((SELECT count(*) FROM marketplace.public_offers) = 0, 'withdrawal removes offer');
SET SESSION AUTHORIZATION cgai_buyer_login;
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000002',false);
SELECT public.assert_true(marketplace.place_order('00000000-0000-4000-8000-000000000014',2,1200,'LKR',2,'00000000-0000-4000-8000-000000000023') IS NULL, 'withdrawn product rejected');
RESET SESSION AUTHORIZATION;
SELECT 'MARKETPLACE STATE AND WITHDRAWAL PASS' AS result;
SET SESSION AUTHORIZATION cgai_profile_login;
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000001',false);
SELECT public.assert_true((marketplace.own_offer('00000000-0000-4000-8000-000000000011') ->> 'approved')::boolean = false, 'withdrawn offer is inactive in owner control');
SELECT set_config('cgai.profile_user_id','00000000-0000-4000-8000-000000000004',false);
SELECT public.assert_true(marketplace.own_offer('00000000-0000-4000-8000-000000000011') IS NULL, 'other artisan cannot see private quantity');
RESET SESSION AUTHORIZATION;
