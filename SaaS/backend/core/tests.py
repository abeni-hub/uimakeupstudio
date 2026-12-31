from datetime import date, time, timedelta
from decimal import Decimal

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import (
    Appointment,
    Branch,
    Customer,
    Employee,
    InventoryItem,
    Notification,
    Order,
    Package,
    PayrollEntry,
    PayrollPeriod,
    Plan,
    Role,
    SalaryType,
    Service,
    StaffInvite,
    Tenant,
    TenantStatus,
    User,
)
from core.services import provision_tenant


@override_settings(ENABLE_DEMO_ACCOUNTS=False)
class BeautyOSTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.pro_plan = Plan.objects.create(code='professional', name='Professional', price_monthly=5900, currency='USD')
        self.trial_plan = Plan.objects.create(code='trial', name='Trial', price_monthly=0, currency='USD')

        self.superadmin = User.objects.create_superuser(email='admin@beautyos.app', password='StrongPassword!23', full_name='Admin')

        self.t1 = provision_tenant(name='U and I', slug='uandi', plan=self.pro_plan, status=TenantStatus.ACTIVE, currency='ETB')
        self.b1 = self.t1.branches.first()
        self.owner1 = User.objects.create_user(email='o1@uandi.com', password='StrongPassword!23', full_name='Owner One', tenant=self.t1, role=Role.SALON_OWNER)
        self.emp1 = Employee.objects.create(tenant=self.t1, user=self.owner1, position='Owner', branch=self.b1, salary_type=SalaryType.MONTHLY, salary_amount=Decimal('20000'), commission_pct=Decimal('10'))
        self.recep1 = User.objects.create_user(email='r1@uandi.com', password='StrongPassword!23', full_name='Recep One', tenant=self.t1, role=Role.RECEPTIONIST)
        self.emp_r1 = Employee.objects.create(tenant=self.t1, user=self.recep1, position='Front Desk', branch=self.b1, salary_type=SalaryType.DAILY, salary_amount=Decimal('500'))
        self.emp_h1_user = User.objects.create_user(email='h1@uandi.com', password='StrongPassword!23', full_name='Hourly Stylist', tenant=self.t1, role=Role.HAIR_STYLIST)
        self.emp_h1 = Employee.objects.create(tenant=self.t1, user=self.emp_h1_user, position='Stylist', branch=self.b1, salary_type=SalaryType.HOURLY, salary_amount=Decimal('200'))
        self.emp_c1_user = User.objects.create_user(email='c1@uandi.com', password='StrongPassword!23', full_name='Commission Artist', tenant=self.t1, role=Role.MAKEUP_ARTIST)
        self.emp_c1 = Employee.objects.create(tenant=self.t1, user=self.emp_c1_user, position='Artist', branch=self.b1, salary_type=SalaryType.COMMISSION, salary_amount=Decimal('1000'), commission_pct=Decimal('20'))

        self.svc1 = Service.objects.create(tenant=self.t1, name='Bridal Makeup', price=Decimal('5000'), duration_minutes=60, prep_minutes=15, cleanup_minutes=15)
        self.cust1 = Customer.objects.create(tenant=self.t1, full_name='Meron', phone='+251911000001')
        self.prod1 = InventoryItem.objects.create(tenant=self.t1, name='Foundation', sku='FDN-1', purchase_price=Decimal('500'), selling_price=Decimal('1000'), stock_quantity=Decimal('10'), min_stock_level=Decimal('3'))
        self.pkg1 = Package.objects.create(tenant=self.t1, name='5 Blowouts', price=Decimal('3000'), sessions_total=5, validity_days=90)

        self.t2 = provision_tenant(name='Lumiere', slug='lumiere', plan=self.trial_plan, status=TenantStatus.TRIAL, currency='ETB')
        self.owner2 = User.objects.create_user(email='o2@lumiere.com', password='StrongPassword!23', full_name='Owner Two', tenant=self.t2, role=Role.SALON_OWNER)

    def _auth(self, user):
        self.client.force_authenticate(user=user)

    def test_platform_endpoints_strictly_forbid_tenants(self):
        for user in (self.owner1, self.recep1, self.owner2):
            self._auth(user)
            self.assertEqual(self.client.get('/api/platform/overview/').status_code, 403)
            self.assertEqual(self.client.post('/api/platform/tenants/', {'name': 'X', 'slug': 'xxx'}).status_code, 403)
            self.assertEqual(self.client.post('/api/platform/plans/', {'code': 'x', 'name': 'X'}).status_code, 403)

    def test_platform_mrr_is_in_major_dollars_not_cents(self):
        self._auth(self.superadmin)
        resp = self.client.get('/api/platform/overview/')
        self.assertEqual(resp.status_code, 200)
        # 5900 cents must return 59.0, NOT 5900.0
        self.assertEqual(resp.data['stats']['monthly_revenue'], 59.0)
        self.assertEqual(resp.data['mrr_history'][-1]['mrr'], 59.0)

    def test_tenant_isolation(self):
        self._auth(self.owner2)
        resp = self.client.get('/api/salon/customers/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data), 0)
        resp_detail = self.client.get(f'/api/salon/customers/{self.cust1.id}/')
        self.assertEqual(resp_detail.status_code, 404)

    def test_tenant_settings_rbac_and_immutable_fields(self):
        self._auth(self.recep1)
        self.assertEqual(self.client.patch('/api/salon/settings/', {'name': 'Hacked'}).status_code, 403)

        self._auth(self.owner1)
        resp = self.client.patch('/api/salon/settings/', {'name': 'U and I Studio', 'status': 'suspended', 'slug': 'hacked'})
        self.assertEqual(resp.status_code, 200)
        self.t1.refresh_from_db()
        self.assertEqual(self.t1.name, 'U and I Studio')
        self.assertEqual(self.t1.status, TenantStatus.ACTIVE)
        self.assertEqual(self.t1.slug, 'uandi')

    def test_appointment_overlap_prevention(self):
        self._auth(self.recep1)
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        # Service is 60+15+15 = 90 min -> 09:00 to 10:30
        r1 = self.client.post('/api/salon/appointments/', {
            'branch_id': str(self.b1.id),
            'customer_id': str(self.cust1.id),
            'employee_id': str(self.emp1.id),
            'service_id': str(self.svc1.id),
            'scheduled_date': tomorrow,
            'start_time': '09:00',
        }, format='json')
        self.assertEqual(r1.status_code, 201)

        # Overlapping slot 09:30 must be rejected!
        r2 = self.client.post('/api/salon/appointments/', {
            'branch_id': str(self.b1.id),
            'customer_id': str(self.cust1.id),
            'employee_id': str(self.emp1.id),
            'service_id': str(self.svc1.id),
            'scheduled_date': tomorrow,
            'start_time': '09:30',
        }, format='json')
        self.assertEqual(r2.status_code, 400)

        # Exact end boundary 10:30 is allowed!
        r3 = self.client.post('/api/salon/appointments/', {
            'branch_id': str(self.b1.id),
            'customer_id': str(self.cust1.id),
            'employee_id': str(self.emp1.id),
            'service_id': str(self.svc1.id),
            'scheduled_date': tomorrow,
            'start_time': '10:30',
        }, format='json')
        self.assertEqual(r3.status_code, 201)

    def test_order_server_pricing_stock_deduction_and_reports_collected(self):
        self._auth(self.recep1)
        resp = self.client.post('/api/salon/orders/', {
            'branch_id': str(self.b1.id),
            'customer_id': str(self.cust1.id),
            'items': [
                {'kind': 'service', 'id': str(self.svc1.id), 'quantity': 1, 'employee_id': str(self.emp_c1.id), 'unit_price': 1},
                {'kind': 'product', 'id': str(self.prod1.id), 'quantity': 2},
            ],
        }, format='json')
        self.assertEqual(resp.status_code, 201)
        order_id = resp.data['id']
        # Forged unit_price=1 ignored -> 5000 + 2*1000 = 7000
        self.assertEqual(resp.data['total'], 7000.0)
        self.prod1.refresh_from_db()
        self.assertEqual(self.prod1.stock_quantity, Decimal('8.00'))

        # Overpayment rejected
        over = self.client.post(f'/api/salon/orders/{order_id}/payments/', {'amount': 9000, 'method': 'cash'}, format='json')
        self.assertEqual(over.status_code, 400)

        # Valid full payment marks paid & awards loyalty points (7000 // 100 = 70)
        pay = self.client.post(f'/api/salon/orders/{order_id}/payments/', {'amount': 7000, 'method': 'mobile_money'}, format='json')
        self.assertEqual(pay.status_code, 201)
        self.assertEqual(pay.data['order']['payment_status'], 'paid')
        self.cust1.refresh_from_db()
        self.assertEqual(self.cust1.loyalty_points, 70)

        # Reports MUST report collected = 7000.0 (not 0!) and real employee name!
        self._auth(self.owner1)
        rep = self.client.get('/api/salon/reports/')
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(rep.data['collected'], 7000.0)
        self.assertEqual(rep.data['by_employee'][0]['name'], 'Commission Artist')
        self.assertEqual(rep.data['by_employee'][0]['commission'], 1000.0)

    def test_package_sale_records_order_payment_and_redeems(self):
        self._auth(self.recep1)
        sale = self.client.post(f'/api/salon/packages/{self.pkg1.id}/sell/', {
            'customer_id': str(self.cust1.id),
            'payment_method': 'cash',
            'paid_now': True,
        }, format='json')
        self.assertEqual(sale.status_code, 201)
        self.assertEqual(Order.objects.filter(tenant=self.t1).count(), 1)
        cp_id = sale.data['id']
        red = self.client.post(f'/api/salon/customer-packages/{cp_id}/redeem/')
        self.assertEqual(red.status_code, 200)
        self.assertEqual(red.data['sessions_left'], 4)

    def test_payroll_handles_all_salary_types_and_guards(self):
        self._auth(self.owner1)
        today = timezone.localdate()
        run = self.client.post('/api/salon/payroll/run/', {
            'period_start': today.isoformat(),
            'period_end': today.isoformat(),
            'units_by_employee': {
                str(self.emp_r1.id): '3',
                str(self.emp_h1.id): '10',
            },
        }, format='json')
        self.assertEqual(run.status_code, 201)
        period_id = run.data['id']
        by_name = {e['employee_name']: e for e in run.data['payroll_entries']}
        self.assertEqual(float(by_name['Owner One']['salary_amount']), 20000.0)
        self.assertEqual(float(by_name['Recep One']['salary_amount']), 1500.0)  # 3 * 500
        self.assertEqual(float(by_name['Hourly Stylist']['salary_amount']), 2000.0)  # 10 * 200
        self.assertEqual(float(by_name['Commission Artist']['salary_amount']), 0.0)  # commission-only!

        # Cannot pay draft directly
        self.assertEqual(self.client.post(f'/api/salon/payroll/{period_id}/pay/').status_code, 400)
        # Approve -> pay succeeds and records salary expense
        self.assertEqual(self.client.post(f'/api/salon/payroll/{period_id}/approve/').status_code, 200)
        self.assertEqual(self.client.post(f'/api/salon/payroll/{period_id}/pay/').status_code, 200)
        # Double pay rejected
        self.assertEqual(self.client.post(f'/api/salon/payroll/{period_id}/pay/').status_code, 400)

    def test_invite_only_staff_onboarding(self):
        self._auth(self.owner1)
        inv = self.client.post('/api/salon/staff/invite/', {
            'email': 'new@uandi.com',
            'full_name': 'New Stylist',
            'role': 'hair_stylist',
            'position': 'Stylist',
        }, format='json')
        self.assertEqual(inv.status_code, 201)
        token = inv.data['token']

        # Anonymous accept works and assigns invited role (cannot escalate!)
        anon = APIClient()
        ok = anon.post('/api/auth/accept-invite/', {'token': token, 'password': 'StrongPassword!99', 'role': 'salon_owner'}, format='json')
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(ok.data['user']['role'], 'hair_stylist')

        # Reusing token fails
        again = anon.post('/api/auth/accept-invite/', {'token': token, 'password': 'StrongPassword!99'}, format='json')
        self.assertEqual(again.status_code, 400)

    def test_public_catalog_and_booking_endpoint(self):
        anon = APIClient()
        cat = anon.get('/api/public/uandi/catalog/')
        self.assertEqual(cat.status_code, 200)
        self.assertEqual(len(cat.data['services']), 1)

        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        book = anon.post('/api/public/uandi/bookings/', {
            'name': 'Website Guest',
            'phone': '+251911777777',
            'service_id': str(self.svc1.id),
            'date': tomorrow,
            'time': '14:00',
        }, format='json')
        self.assertEqual(book.status_code, 201)
        self.assertTrue(Notification.objects.filter(tenant=self.t1, title='New online booking request').exists())

    def test_demo_accounts_disabled_returns_404(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/auth/demo-accounts/').status_code, 404)
        self.assertEqual(anon.post('/api/auth/demo-login/', {'email': 'admin@beautyos.app'}).status_code, 404)

    def test_health_and_catalog_cache_invalidation(self):
        anon = APIClient()
        health = anon.get('/api/health/')
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.data['status'], 'ok')

        # Prime cache
        first = anon.get('/api/public/uandi/catalog/')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data['services'][0]['name'], self.svc1.name)

        # Updating a service through Admin immediately invalidates cached catalog
        self._auth(self.owner1)
        upd = self.client.patch(f'/api/salon/services/{self.svc1.id}/', {'name': 'Updated Makeup'}, format='json')
        self.assertEqual(upd.status_code, 200)
        second = anon.get('/api/public/uandi/catalog/')
        self.assertEqual(second.data['services'][0]['name'], 'Updated Makeup')
