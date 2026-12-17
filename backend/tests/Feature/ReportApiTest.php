<?php

namespace Tests\Feature;

use App\Enums\BeneficiaryStatus;
use App\Enums\NeedStatus;
use App\Jobs\GenerateReportSnapshot;
use App\Models\Application;
use App\Models\Beneficiary;
use App\Models\Donation;
use App\Models\Donor;
use App\Models\EducationalNeed;
use App\Models\Fund;
use App\Models\ImpactUpdate;
use App\Models\Payment;
use App\Models\Region;
use App\Models\ReportRequest;
use App\Models\ReportSnapshot;
use App\Models\School;
use App\Models\User;
use App\Services\Reports\ReportTemplateRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use LogicException;
use RuntimeException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class ReportApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_report_dashboard_requires_authentication(): void
    {
        $this->getJson('/api/v1/reports/dashboard')
            ->assertUnauthorized();
    }

    public function test_report_dashboard_is_permission_and_data_aware(): void
    {
        $seed = $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view', 'funds.view');

        $response = $this->getJson('/api/v1/reports/dashboard')
            ->assertOk()
            ->assertJsonPath('message', __('api.reports.dashboard_retrieved'));

        $templateKeys = array_column($response->json('data.templates'), 'key');
        $regionValues = array_column($response->json('data.filter_options.regions'), 'value');
        $yearValues = array_column($response->json('data.filter_options.academic_years'), 'value');
        $fundingValues = array_column($response->json('data.filter_options.funding_statuses'), 'value');

        $this->assertContains('beneficiary-summary', $templateKeys);
        $this->assertContains('funding-gap', $templateKeys);
        $this->assertNotContains('school-payments', $templateKeys);
        $this->assertContains((string) $seed['region']->id, $regionValues);
        $this->assertContains('2026', $yearValues);
        $this->assertContains('funding_gap', $fundingValues);
    }

    public function test_report_request_is_queued_with_available_filters_only(): void
    {
        Queue::fake();
        $seed = $this->seedReportRecords();
        $user = $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'PDF',
            'filters' => [
                'region_id' => (string) $seed['region']->id,
                'academic_year' => '2026',
                'support_status' => BeneficiaryStatus::ActiveSupport->value,
                'funding_status' => 'funding_gap',
            ],
            'fields' => ['name', 'school', 'funding_status'],
        ])
            ->assertCreated()
            ->assertJsonPath('message', __('api.reports.request_queued'))
            ->assertJsonPath('data.status', 'queued')
            ->assertJsonPath('data.progress', 5)
            ->assertJsonPath('data.fields', ['name', 'school', 'funding_status'])
            ->assertJsonPath('data.snapshot_uuid', null);

        $this->assertDatabaseHas('report_requests', [
            'requested_by' => $user->id,
            'template_key' => 'beneficiary-summary',
            'status' => 'queued',
        ]);
        Queue::assertPushed(GenerateReportSnapshot::class, 1);
    }

    public function test_report_request_rejects_columns_the_report_does_not_have(): void
    {
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'PDF',
            'fields' => ['name', 'password'],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('fields');

        $this->assertSame(0, ReportRequest::count());
    }

    public function test_generated_report_is_kept_and_reused_until_regenerated(): void
    {
        $seed = $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');
        $payload = ['template_key' => 'beneficiary-summary', 'format' => 'PDF'];

        $first = $this->postJson('/api/v1/reports/generate', $payload)
            ->assertCreated()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.reused_snapshot', false)
            ->assertJsonPath('data.snapshot_version', 1);

        $v1 = ReportSnapshot::query()->where('uuid', $first->json('data.snapshot_uuid'))->firstOrFail();
        $this->assertSame(1, $v1->row_count);

        // New data does not change what a repeated request shows: the stored snapshot answers it.
        $this->createBeneficiary($seed, 'BEN-RPT-002', 'Second');

        $this->postJson('/api/v1/reports/generate', $payload)
            ->assertCreated()
            ->assertJsonPath('message', __('api.reports.snapshot_reused'))
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.reused_snapshot', true)
            ->assertJsonPath('data.snapshot_uuid', $v1->uuid);

        $this->assertSame(1, ReportSnapshot::count());

        $regenerated = $this->postJson('/api/v1/reports/generate', $payload + ['regenerate' => true])
            ->assertCreated()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.regenerate', true)
            ->assertJsonPath('data.reused_snapshot', false)
            ->assertJsonPath('data.snapshot_version', 2);

        $v2 = ReportSnapshot::query()->where('uuid', $regenerated->json('data.snapshot_uuid'))->firstOrFail();
        $this->assertSame(2, $v2->row_count);
        $this->assertSame($v1->parameters_hash, $v2->parameters_hash);

        // The first version is still there, unchanged.
        $this->assertSame(1, $v1->fresh()->row_count);
        $this->assertSame(2, ReportSnapshot::count());

        $this->getJson('/api/v1/reports/snapshots?parameters_hash='.$v1->parameters_hash)
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.version', 2)
            ->assertJsonPath('data.0.is_latest', true)
            ->assertJsonPath('data.1.version', 1)
            ->assertJsonPath('data.1.is_latest', false)
            ->assertJsonPath('data.1.latest_version', 2);

        $this->getJson('/api/v1/reports/dashboard')
            ->assertOk()
            ->assertJsonPath('data.saved_reports.0.uuid', $v2->uuid)
            ->assertJsonPath('data.templates.0.latest_snapshot.uuid', $v2->uuid)
            ->assertJsonPath('data.templates.0.latest_snapshot.version', 2);
    }

    public function test_different_parameters_get_their_own_snapshot(): void
    {
        $seed = $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $this->postJson('/api/v1/reports/generate', ['template_key' => 'beneficiary-summary', 'format' => 'PDF'])->assertCreated();
        $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'CSV',
            'filters' => ['region_id' => (string) $seed['region']->id],
        ])->assertCreated()->assertJsonPath('data.reused_snapshot', false);
        // The format is how a snapshot is downloaded, not what it holds.
        $this->postJson('/api/v1/reports/generate', ['template_key' => 'beneficiary-summary', 'format' => 'Excel'])
            ->assertCreated()
            ->assertJsonPath('data.reused_snapshot', true);

        $this->assertSame(2, ReportSnapshot::count());
        $this->assertSame([1, 1], ReportSnapshot::query()->orderBy('id')->pluck('version')->all());
    }

    public function test_snapshots_cannot_be_changed(): void
    {
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');
        $this->postJson('/api/v1/reports/generate', ['template_key' => 'beneficiary-summary', 'format' => 'PDF'])->assertCreated();

        $snapshot = ReportSnapshot::query()->firstOrFail();

        $this->expectException(LogicException::class);
        $snapshot->update(['row_count' => 99]);
    }

    public function test_queued_requests_for_the_same_report_share_one_generation(): void
    {
        Queue::fake();
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');
        $payload = ['template_key' => 'beneficiary-summary', 'format' => 'PDF'];

        $first = $this->postJson('/api/v1/reports/generate', $payload)->assertJsonPath('data.status', 'queued');
        $second = $this->postJson('/api/v1/reports/generate', $payload)->assertJsonPath('data.status', 'queued');

        foreach (ReportRequest::query()->orderBy('id')->pluck('id') as $id) {
            app()->call([new GenerateReportSnapshot($id), 'handle']);
        }

        $this->assertSame(1, ReportSnapshot::count());

        $this->getJson('/api/v1/reports/requests/'.$first->json('data.uuid'))
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.reused_snapshot', false);

        $this->getJson('/api/v1/reports/requests/'.$second->json('data.uuid'))
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.reused_snapshot', true)
            ->assertJsonPath('data.snapshot_version', 1);
    }

    public function test_failed_generation_marks_the_request_failed(): void
    {
        Queue::fake();
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $response = $this->postJson('/api/v1/reports/generate', ['template_key' => 'beneficiary-summary', 'format' => 'PDF']);
        $request = ReportRequest::query()->where('uuid', $response->json('data.uuid'))->firstOrFail();

        (new GenerateReportSnapshot($request->id))->failed(new RuntimeException('Database went away'));

        $this->assertSame('failed', $request->fresh()->status);
        $this->assertStringContainsString('Database went away', $request->fresh()->error_message);

        // The reader sees a plain message, not the internal error.
        $this->getJson('/api/v1/reports/requests/'.$request->uuid)
            ->assertOk()
            ->assertJsonPath('data.status', 'failed')
            ->assertJsonPath('data.error', __('api.reports.generation_failed'));
        $this->assertSame(0, ReportSnapshot::count());
    }

    public function test_requests_are_private_and_snapshots_follow_report_permissions(): void
    {
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view', 'funds.view');

        $request = $this->postJson('/api/v1/reports/generate', ['template_key' => 'funding-gap', 'format' => 'Excel'])
            ->assertCreated();
        $snapshot = $request->json('data.snapshot_uuid');

        // Another reader without funding access sees neither the request nor the snapshot.
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $this->getJson('/api/v1/reports/requests/'.$request->json('data.uuid'))->assertNotFound();
        $this->getJson('/api/v1/reports/snapshots/'.$snapshot)->assertForbidden();
        $this->get('/api/v1/reports/snapshots/'.$snapshot.'/export?format=csv')->assertForbidden();
        $this->getJson('/api/v1/reports/snapshots')->assertOk()->assertJsonCount(0, 'data');

        // A reader who may see funding reports opens the same snapshot without generating it again.
        $this->actingWithPermissions('reports.view', 'funds.view');

        $this->getJson('/api/v1/reports/snapshots/'.$snapshot)->assertOk()->assertJsonPath('data.uuid', $snapshot);
        $this->getJson('/api/v1/reports/snapshots')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_snapshot_preview_is_shown_in_the_readers_language(): void
    {
        $seed = $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $snapshot = $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'PDF',
            'filters' => ['region_id' => (string) $seed['region']->id],
            'fields' => ['name', 'status', 'amount_required'],
        ])->json('data.snapshot_uuid');

        $this->getJson('/api/v1/reports/snapshots/'.$snapshot)
            ->assertOk()
            ->assertJsonPath('data.title', 'Beneficiary Summary')
            ->assertJsonPath('data.columns.0.label', 'Name')
            ->assertJsonPath('data.columns.2.label', 'Required')
            ->assertJsonPath('data.rows.0', ['Report Child', 'Active support', '100,000'])
            ->assertJsonPath('data.filters.0.label', 'Region')
            ->assertJsonPath('data.filters.0.value', 'Report Region')
            ->assertJsonPath('data.parameters.filters.region_id', (string) $seed['region']->id)
            ->assertJsonPath('data.parameters.columns', ['name', 'status', 'amount_required'])
            ->assertJsonPath('data.parameters.sort.direction', 'asc')
            ->assertJsonPath('data.summary.0.label', 'Beneficiaries')
            ->assertJsonPath('data.summary.0.value', '1');

        $this->withHeader('X-Locale', 'fr')
            ->getJson('/api/v1/reports/snapshots/'.$snapshot)
            ->assertOk()
            ->assertJsonPath('data.title', 'Résumé des bénéficiaires')
            ->assertJsonPath('data.columns.0.label', 'Nom')
            ->assertJsonPath('data.rows.0.2', "100\u{202F}000")
            ->assertJsonPath('data.filters.0.label', 'Région');
    }

    public function test_snapshot_exports_are_rendered_on_request(): void
    {
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $snapshot = $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'CSV',
            'fields' => ['reference', 'name', 'amount_required', 'funding_status'],
        ])->json('data.snapshot_uuid');

        $csv = $this->get('/api/v1/reports/snapshots/'.$snapshot.'/export?format=csv')
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')
            ->assertDownload('beneficiary-summary-v1-'.now()->format('Y-m-d').'.csv')
            ->streamedContent();

        $this->assertStringStartsWith("\u{FEFF}", $csv);
        $lines = preg_split('/\R/', trim(substr($csv, 3)));
        $this->assertSame('Reference,Name,Required,"Funding status"', $lines[0]);
        $this->assertSame('BEN-RPT-001,"Report Child",100000,"Partially Funded"', $lines[1]);

        if (class_exists(\ZipArchive::class)) {
            $xlsx = $this->get('/api/v1/reports/snapshots/'.$snapshot.'/export?format=xlsx')
                ->assertOk()
                ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            $this->assertStringStartsWith('PK', file_get_contents($xlsx->baseResponse->getFile()->getPathname()));
        }

        $pdf = $this->get('/api/v1/reports/snapshots/'.$snapshot.'/export?format=pdf&disposition=inline')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
        $this->assertStringContainsString('inline', (string) $pdf->headers->get('Content-Disposition'));

        $this->get('/api/v1/reports/snapshots/'.$snapshot.'/export?format=docx')
            ->assertStatus(422);
    }

    public function test_every_report_generates_and_has_translated_columns(): void
    {
        $this->seedReportRecords(withActivity: true);
        $this->actingWithPermissions(
            'reports.view', 'beneficiaries.view', 'funds.view', 'payments.view',
            'applications.view', 'donations.view', 'impact_updates.view', 'schools.view',
        );

        foreach (app(ReportTemplateRegistry::class)->all() as $key => $template) {
            $response = $this->postJson('/api/v1/reports/generate', ['template_key' => $key, 'format' => $template->defaultFormat()])
                ->assertCreated()
                ->assertJsonPath('data.status', 'completed');

            $snapshot = ReportSnapshot::query()->where('uuid', $response->json('data.snapshot_uuid'))->firstOrFail();
            $this->assertGreaterThan(0, $snapshot->row_count, "{$key} returned no rows.");

            foreach ($template->columns() as $column => $definition) {
                foreach (['en', 'fr'] as $locale) {
                    $this->assertTrue(Lang::has('labels.report_columns.'.$column, $locale, false), "{$locale} label missing for {$key}.{$column}");
                }
            }

            foreach ($snapshot->summary as $item) {
                foreach (['en', 'fr'] as $locale) {
                    $this->assertTrue(Lang::has($item['label'], $locale, false), "{$locale} label missing for {$item['label']}");
                }
            }

            $this->withHeader('X-Locale', 'fr')
                ->getJson('/api/v1/reports/snapshots/'.$snapshot->uuid)
                ->assertOk();
        }
    }

    public function test_report_request_rejects_unavailable_filters(): void
    {
        $this->seedReportRecords();
        $this->actingWithPermissions('reports.view', 'beneficiaries.view');

        $this->postJson('/api/v1/reports/generate', [
            'template_key' => 'beneficiary-summary',
            'format' => 'PDF',
            'filters' => [
                'academic_year' => '2039',
            ],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('message', __('api.reports.request_invalid'))
            ->assertJsonValidationErrors('filters.academic_year');

        $this->assertSame(0, ReportRequest::count());
    }

    private function actingWithPermissions(string ...$permissions): User
    {
        $user = User::create([
            'name' => 'Reports User',
            'email' => 'reports-user-'.uniqid('', true).'@example.test',
            'password' => 'password',
        ]);

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(
                ['name' => $permission, 'guard_name' => 'web'],
                ['group' => str($permission)->before('.')->toString()],
            );
        }

        $user->givePermissionTo($permissions);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Sanctum::actingAs($user);

        return $user;
    }

    private function seedReportRecords(bool $withActivity = false): array
    {
        $region = Region::create([
            'code' => 'REG-RPT',
            'name' => 'Report Region',
        ]);

        $school = School::create([
            'code' => 'SCH-RPT',
            'name' => 'Report School',
            'region_id' => $region->id,
            'verification_status' => 'verified',
        ]);

        $seed = ['region' => $region, 'school' => $school];
        $beneficiary = $this->createBeneficiary($seed, 'BEN-RPT-001', 'Report');

        EducationalNeed::create([
            'beneficiary_id' => $beneficiary->id,
            'type' => 'fees',
            'title' => 'School fees',
            'amount_required' => 100000,
            'amount_funded' => 20000,
            'status' => NeedStatus::PartiallyFunded,
            'academic_year' => '2026',
        ]);

        if ($withActivity) {
            $this->seedActivity($region, $school, $beneficiary);
        }

        return $seed + ['beneficiary' => $beneficiary];
    }

    private function createBeneficiary(array $seed, string $reference, string $firstName): Beneficiary
    {
        return Beneficiary::create([
            'internal_id' => $reference,
            'school_id' => $seed['school']->id,
            'region_id' => $seed['region']->id,
            'status' => BeneficiaryStatus::ActiveSupport,
            'first_name' => $firstName,
            'last_name' => 'Child',
            'gender' => 'female',
            'education_level' => 'Form 2',
            'admission_date' => now()->toDateString(),
        ]);
    }

    /** Applications, donations, payments and impact updates, so that every report has rows. */
    private function seedActivity(Region $region, School $school, Beneficiary $beneficiary): void
    {
        $staff = User::create([
            'name' => 'Finance Officer',
            'email' => 'finance-'.uniqid('', true).'@example.test',
            'password' => 'password',
        ]);

        Application::create([
            'source' => 'online',
            'status' => 'review_pending',
            'applicant_name' => 'Grace N.',
            'gender' => 'female',
            'region_id' => $region->id,
            'school_id' => $school->id,
            'submitted_at' => now()->subDays(4),
        ]);

        $fund = Fund::create([
            'code' => 'FND-RPT',
            'name' => 'Report Fund',
            'slug' => 'report-fund',
            'currency' => 'XAF',
            'restriction_type' => 'education',
            'status' => 'active',
            'created_by' => $staff->id,
        ]);

        $donor = Donor::create([
            'name' => 'Hope Partners',
            'email' => 'hope@example.test',
            'type' => 'organization',
            'status' => 'active',
        ]);

        Donation::create([
            'reference_number' => 'DON-RPT-001',
            'idempotency_key' => 'idem-rpt-001',
            'donor_id' => $donor->id,
            'fund_id' => $fund->id,
            'amount' => 50000,
            'currency' => 'XAF',
            'method' => 'bank_transfer',
            'provider' => 'manual',
            'provider_reference' => 'BANK-RPT-001',
            'status' => 'confirmed',
            'donated_at' => now(),
            'confirmed_at' => now(),
        ]);

        Payment::create([
            'payment_reference' => 'PAY-RPT-001',
            'fund_id' => $fund->id,
            'school_id' => $school->id,
            'beneficiary_id' => $beneficiary->id,
            'payee_type' => 'school',
            'payee_name' => $school->name,
            'amount' => 20000,
            'currency' => 'XAF',
            'method' => 'bank_transfer',
            'payment_date' => now()->toDateString(),
            'approved_by' => $staff->id,
            'status' => 'paid',
        ]);

        ImpactUpdate::create([
            'beneficiary_id' => $beneficiary->id,
            'title' => 'Term report',
            'body' => 'Progressing well.',
            'visibility' => 'private',
            'published_at' => now(),
        ]);
    }
}
