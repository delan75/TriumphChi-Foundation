<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Snapshots are written once per generation and never updated: a regeneration adds
        // the next version for the same parameters, so the history stays complete.
        Schema::create('report_snapshots', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('template_key')->index();
            $table->string('category')->index();
            $table->char('parameters_hash', 64);
            $table->unsignedInteger('version');
            $table->json('parameters');
            $table->json('columns');
            $table->json('summary')->nullable();
            $table->longText('rows');
            $table->unsignedInteger('row_count')->default(0);
            $table->foreignId('generated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('report_request_id')->nullable()->constrained('report_requests')->nullOnDelete();
            $table->timestamp('generated_at')->index();
            $table->timestamp('created_at')->nullable();

            $table->unique(['parameters_hash', 'version']);
            $table->index(['template_key', 'generated_at']);
        });

        Schema::table('report_requests', function (Blueprint $table) {
            $table->char('parameters_hash', 64)->nullable()->after('fields')->index();
            $table->foreignId('report_snapshot_id')->nullable()->after('parameters_hash')
                ->constrained('report_snapshots')->nullOnDelete();
            $table->string('error_message', 500)->nullable()->after('failed_at');
        });
    }

    public function down(): void
    {
        Schema::table('report_requests', function (Blueprint $table) {
            $table->dropConstrainedForeignId('report_snapshot_id');
            $table->dropIndex(['parameters_hash']);
            $table->dropColumn(['parameters_hash', 'error_message']);
        });

        Schema::dropIfExists('report_snapshots');
    }
};
