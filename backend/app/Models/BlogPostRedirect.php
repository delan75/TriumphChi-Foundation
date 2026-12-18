<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * An earlier link (slug) of a blog post that has been public. Visiting it
 * opens the post at its current link.
 */
class BlogPostRedirect extends Model
{
    protected $fillable = [
        'blog_post_id',
        'locale',
        'slug',
        'created_by',
    ];

    public function post()
    {
        return $this->belongsTo(BlogPost::class, 'blog_post_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
