import React, { useEffect, useState } from 'react';
import { Star, X, MessageSquare, CheckCircle } from 'lucide-react';
import { submitHospitalReview, subscribeHospitalReviews } from '../services/firestoreService';
import { formatTimestamp } from '../constants/workflow';

export function SubmitRatingModal({ request, userProfile, onClose, onSubmitted }) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError('Please select a star rating between 1 and 5.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await submitHospitalReview({
        requestId: request.id,
        hospitalId: request.hospitalId,
        userId: userProfile.uid,
        userName: userProfile.fullName || userProfile.email,
        rating,
        comment,
      });
      if (onSubmitted) onSubmitted(result);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit rating.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-7 border-4 border-yellow-400/40">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h2 className="text-2xl font-black text-gray-900">Rate Hospital Service</h2>
            <p className="text-sm font-bold text-purple-600 mt-1">
              {request.hospitalName || request.hospital}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 p-1.5 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <p className="text-sm font-black text-gray-700 mb-3 text-center">
              How was your emergency care experience?
            </p>
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1.5 transition-transform hover:scale-125"
                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                  >
                    <Star
                      className={`w-9 h-9 transition-colors ${
                        active ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            {rating > 0 && (
              <p className="text-center text-sm font-black text-yellow-600 mt-2">
                {rating} / 5 Stars
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-black text-gray-700 mb-2">
              Write a Review (Optional)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on staff response, equipment availability, and care quality..."
              className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 text-sm font-semibold resize-none"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || rating < 1}
            className="w-full bg-gradient-to-r from-yellow-500 to-orange-500 text-white py-4 rounded-2xl font-black shadow-xl hover:scale-[1.02] transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <CheckCircle className="w-5 h-5" />
            {submitting ? 'Submitting...' : 'Submit Rating & Review'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function HospitalReviewsModal({ hospital, onClose }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hospital?.id) return;
    const unsub = subscribeHospitalReviews(
      hospital.id,
      (items) => {
        setReviews(items);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [hospital?.id]);

  const avg = Number(hospital?.reviewCount || 0) > 0 ? Number(hospital.averageRating || 0).toFixed(1) : 'New';

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col border-4 border-purple-300">
        <div className="px-6 py-5 bg-gradient-to-r from-purple-600 to-pink-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-xl font-black">{hospital.name}</h2>
            <p className="text-xs font-bold text-white/90 flex items-center gap-1.5 mt-1">
              <Star className="w-4 h-4 fill-yellow-300 text-yellow-300" />
              {avg} ({hospital.reviewCount || 0} verified reviews)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {loading ? (
            <p className="text-center text-gray-500 font-bold py-8">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="text-center py-10 text-gray-400">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p className="font-black text-base">No reviews yet</p>
              <p className="text-xs font-semibold mt-1">
                Reviews appear here after patients complete an emergency request.
              </p>
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-2xl border-2 border-purple-100 bg-purple-50/40"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-black text-sm text-gray-900">{rev.userName || 'Patient'}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {rev.comment && (
                  <p className="text-sm text-gray-700 font-medium leading-relaxed">{rev.comment}</p>
                )}
                <p className="text-[11px] text-gray-400 font-bold mt-2">
                  {formatTimestamp(rev.createdAt || rev.createdAtIso)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
