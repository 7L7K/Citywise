import unittest
from app.city import ProfileRequest, local_profile

class ProfileNegationTests(unittest.TestCase):
    def test_nurse_negative_roles_and_transport(self):
        r=local_profile(ProfileRequest(messages=['I am a night-shift nurse without a car. I do not own a business or coach sports.'],interests=['Small business','Sports']))
        self.assertIn('Transit',r['interests'])
        self.assertFalse(any(x.lower() in {'business','small business','sports','sports & community'} for x in r['interests']))
    def test_affirmed_coach_survives_negative_business(self):
        r=local_profile(ProfileRequest(messages=["I coach basketball but don't own a business"]))
        self.assertIn('Sports & community',r['interests'])
        self.assertNotIn('Business',r['interests'])
    def test_real_owner_and_coach(self):
        r=local_profile(ProfileRequest(messages=['I own a business and coach basketball']))
        self.assertIn('Business',r['interests'])
        self.assertIn('Sports & community',r['interests'])
    def test_baker_kitchen_is_a_question(self):
        r=local_profile(ProfileRequest(messages=['I sell baked goods on Instagram for local pickup.']))
        self.assertIn('kitchen',r['question'])
        self.assertNotIn('home kitchen',r['summary'].lower())
    def test_model_question_is_not_a_personal_fact(self):
        r=local_profile(ProfileRequest(messages=['Question: Do you own a business or coach sports?\nAnswer: I am a nurse without a car.']))
        self.assertEqual(r['interests'],['Transit'])
    def test_explicit_removed_interest_stays_removed(self):
        r=local_profile(ProfileRequest(messages=['I coach basketball and own a business'],interests=['Small business','Sports','Transit'],removed=['Small business','Sports']))
        self.assertEqual(r['interests'],['Transit'])
